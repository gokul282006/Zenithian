import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-[11px] font-mono text-slate-400">
        <span>{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:text-cyan-400 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed custom-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text, keyPrefix = 'in') {
  const parts = [];
  let remaining = String(text || '');
  let idx = 0;

  const tokenRegex = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/;

  while (remaining.length > 0) {
    const match = remaining.match(tokenRegex);
    if (!match || match.index == null) {
      parts.push(remaining);
      break;
    }

    if (match.index > 0) {
      parts.push(remaining.slice(0, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('[')) {
      const lm = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (lm) {
        parts.push(
          <a
            key={key}
            href={lm[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-cyan-400 underline decoration-blue-500/40 hover:decoration-cyan-400 font-medium"
          >
            {lm[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('`')) {
      parts.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-cyan-300 font-mono text-[0.88em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**')) {
      parts.push(
        <strong key={key} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*')) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    remaining = remaining.slice(match.index + token.length);
  }

  return parts;
}

function renderTextBlocks(segment, blockKey) {
  const lines = segment.split('\n');
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-lg font-display font-extrabold text-slate-900 dark:text-white mt-4 mb-1.5'
          : level === 2
            ? 'text-base font-display font-bold text-slate-900 dark:text-white mt-3.5 mb-1'
            : 'text-sm font-display font-bold text-slate-900 dark:text-white mt-3 mb-1';
      elements.push(
        <h3 key={`${blockKey}-h-${i}`} className={cls}>
          {renderInline(headingMatch[2], `${blockKey}-h-${i}`)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      elements.push(
        <blockquote
          key={`${blockKey}-q-${i}`}
          className="my-2.5 pl-3.5 border-l-2 border-cyan-500/70 bg-cyan-500/5 py-2 pr-3 rounded-r-lg text-xs text-slate-600 dark:text-slate-300 space-y-1"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql, `${blockKey}-ql-${i}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      elements.push(
        <ul key={`${blockKey}-ul-${i}`} className="my-2 pl-5 list-disc space-y-1.5 marker:text-cyan-500">
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInline(item, `${blockKey}-li-${i}-${li}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      elements.push(
        <ol key={`${blockKey}-ol-${i}`} className="my-2 pl-5 list-decimal space-y-1.5 marker:text-cyan-500 marker:font-semibold">
          {items.map((item, li) => (
            <li key={li} className="leading-relaxed">
              {renderInline(item, `${blockKey}-oli-${i}-${li}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`${blockKey}-hr-${i}`} className="my-3 border-slate-200 dark:border-slate-800" />);
      i += 1;
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|>\s?|[-*•]\s+|\d+\.\s+|---+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    elements.push(
      <p key={`${blockKey}-p-${i}`} className="my-2 leading-relaxed whitespace-pre-wrap">
        {renderInline(paraLines.join(' '), `${blockKey}-p-${i}`)}
      </p>
    );
  }

  return elements;
}

export default function ZenMarkdown({ content }) {
  const source = String(content || '');
  const segments = [];
  const fenceRegex = /```([\w+-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  let segIdx = 0;

  while ((match = fenceRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      segments.push(
        ...renderTextBlocks(source.slice(lastIndex, match.index), `seg-${segIdx++}`)
      );
    }
    segments.push(
      <CodeBlock key={`code-${segIdx++}`} lang={match[1]} code={match[2].replace(/\n$/, '')} />
    );
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < source.length) {
    segments.push(...renderTextBlocks(source.slice(lastIndex), `seg-${segIdx++}`));
  }

  return <div className="text-sm text-slate-800 dark:text-slate-100 break-words">{segments}</div>;
}
