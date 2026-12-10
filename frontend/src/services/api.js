import axios from 'axios';

const RAW_VITE_API = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = RAW_VITE_API
  ? (RAW_VITE_API.endsWith('/api') ? RAW_VITE_API : `${RAW_VITE_API}/api`)
  : '/api';

const client = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 45000,
});

export const api = {
  async fetchHealth() {
    try {
      const res = await client.get('/health');
      return { success: true, data: res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.detail || 'Backend service is currently unavailable. Please check backend status.'
      };
    }
  },

  async fetchStatus() {
    try {
      const res = await client.get('/status');
      return { success: true, data: res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.detail || 'Unable to connect to backend diagnostics endpoint.'
      };
    }
  },

  async retrieveLocation(payload) {
    try {
      const res = await client.post('/location/retrieve', payload);
      const data = res.data || {};
      const needsNewsEnrichment =
        RAW_VITE_API &&
        payload?.include_recent_events !== false &&
        (!Array.isArray(data.recent_events) ||
          data.recent_events.length === 0 ||
          data.recent_events.some((ev) => !ev.image_url || ev.feed === 'google_ta_in' || /kiri|giri/i.test(ev.title || '')));

      if (needsNewsEnrichment) {
        try {
          const edgeRes = await axios.get('/api/news', {
            params: {
              location: payload.location,
              state: data?.geo_baseline?.state || payload.state || '',
              country: data?.geo_baseline?.country || payload.country || 'India',
              timeframe: payload.recent_events_timeframe || '7d',
              lat: data?.geo_baseline?.lat || '',
              lon: data?.geo_baseline?.lon || '',
            },
            timeout: 12000,
          });
          if (edgeRes.data?.success) {
            if (Array.isArray(edgeRes.data.recent_events) && edgeRes.data.recent_events.length > 0) {
              data.recent_events = edgeRes.data.recent_events;
              if (edgeRes.data.news_scope_note) {
                data.news_scope_note = edgeRes.data.news_scope_note;
              }
            }
            if ((!data.images || data.images.length === 0) && Array.isArray(edgeRes.data.images)) {
              data.images = edgeRes.data.images;
            }
          }
        } catch {
          // Keep backend data if edge news fallback is unavailable (e.g., local Vite preview)
        }
      }
      return { success: true, data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.detail || 'Unable to retrieve location data from authorized data sources.'
      };
    }
  },

  async reverseGeocode(lat, lon) {
    try {
      const res = await client.get('/location/reverse', { params: { lat, lon } });
      return { success: true, data: res.data };
    } catch (err) {
      // Fallback to direct OpenStreetMap Nominatim lookup if backend route is temporarily unreachable
      try {
        const nomRes = await axios.get('https://nominatim.openstreetmap.org/reverse', {
          params: {
            lat,
            lon,
            format: 'jsonv2',
            addressdetails: 1,
            zoom: 17,
          },
          timeout: 8000,
        });
        const data = nomRes.data || {};
        const addr = data.address || {};
        const placeName =
          addr.road ||
          addr.suburb ||
          addr.neighbourhood ||
          addr.town ||
          addr.city ||
          addr.village ||
          addr.county ||
          data.name ||
          `${Number(lat).toFixed(4)}, ${Number(lon).toFixed(4)}`;
        return {
          success: true,
          data: {
            success: true,
            place_name: placeName,
            city: addr.town || addr.city || addr.village || addr.county || placeName,
            state: addr.state || '',
            country: addr.country || 'India',
            display_name: data.display_name || placeName,
            lat: Number(lat),
            lon: Number(lon),
          },
        };
      } catch (_) {
        return {
          success: false,
          error: 'Unable to resolve clicked location.'
        };
      }
    }
  },

  async generateContent(payload) {
    try {
      const res = await client.post('/content/generate', payload);
      return { success: true, data: res.data };
    } catch (err) {
      return {
        success: false,
        status: err.response?.status,
        error: err.response?.data?.detail || 'AI Content generation service failed or encountered an error.'
      };
    }
  },

  async multiGenerateContent(payload) {
    try {
      const res = await client.post('/content/multi-generate', payload);
      return { success: true, data: res.data };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.detail || 'Multi-platform content generation failed.'
      };
    }
  },

  async fetchStoryboard(payload) {
    try {
      const res = await client.post('/presentations/storyboard', payload);
      return { success: true, storyboard: res.data.storyboard || [] };
    } catch (err) {
      return { success: false, storyboard: [] };
    }
  },

  async verifyOutputStatus(outputId, status, notes = '') {
    try {
      const res = await client.post(`/outputs/${outputId}/verify`, { status, notes });
      return { success: true, data: res.data };
    } catch (err) {
      return { success: false, error: 'Failed to update verification status.' };
    }
  },

  async exportPPTX(payload) {
    try {
      const res = await client.post('/export/pptx', payload, {
        responseType: 'blob'
      });
      
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Zenithian_${payload.location.replace(/\s+/g, '_')}_${payload.audience}.pptx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: 'PowerPoint (.pptx) export failed.'
      };
    }
  },

  async downloadPresentation(presentationId, filename = 'Presentation.pptx') {
    try {
      const res = await client.get(`/presentations/${presentationId}/download`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: 'Presentation download failed. File may need to be regenerated.'
      };
    }
  },

  async getHistory() {
    try {
      const res = await client.get('/history');
      return { success: true, history: res.data.history || [] };
    } catch (err) {
      return { success: false, history: [] };
    }
  },

  async saveHistory(item) {
    try {
      const res = await client.post('/history', item);
      return { success: true, data: res.data.item };
    } catch (err) {
      return { success: false };
    }
  },

  async deleteHistory(id) {
    try {
      await client.delete(`/history/${id}`);
      return { success: true };
    } catch (err) {
      return { success: false };
    }
  },

  async submitComplaint(payload) {
    try {
      const res = await client.post('/complaints/submit', payload);
      return { success: true, data: res.data.complaint };
    } catch (err) {
      if (RAW_VITE_API) {
        try {
          const edgeRes = await axios.post('/api/complaint', payload, { timeout: 10000 });
          if (edgeRes.data?.success && edgeRes.data?.complaint) {
            return { success: true, data: edgeRes.data.complaint };
          }
        } catch {
          // Fall through to client dossier generator
        }
      }
      return {
        success: false,
        error: err.response?.data?.detail || 'Backend complaint API unavailable right now. You can still dispatch directly via email client.'
      };
    }
  },

  async getComplaints() {
    try {
      const res = await client.get('/complaints');
      return { success: true, complaints: res.data.complaints || [] };
    } catch (err) {
      return { success: false, complaints: [] };
    }
  }
};
