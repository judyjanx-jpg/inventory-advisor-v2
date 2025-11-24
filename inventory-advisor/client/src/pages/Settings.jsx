import React, { useState, useEffect } from 'react';
import { Save, RefreshCw, Check, X } from 'lucide-react';

export default function Settings() {
  const [profile, setProfile] = useState({});
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [profRes, connRes] = await Promise.all([
        fetch('/api/settings/profile'),
        fetch('/api/settings/connections')
      ]);
      const profData = await profRes.json();
      const connData = await connRes.json();
      if (profData.success) setProfile(profData.profile || {});
      if (connData.success) setConnections(connData.connections || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      await fetch('/api/settings/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile)
      });
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setSaving(false);
    }
  };

  const triggerSync = async (platform) => {
    try {
      await fetch(`/api/sync/${platform}`, { method: 'POST' });
      fetchData();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <div className="p-8 text-center text-gray-500">Loading...</div>;

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

      <div className="bg-white rounded-lg shadow mb-6">
        <div className="px-6 py-4 border-b"><h2 className="text-lg font-semibold">Business Profile</h2></div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Business Name</label>
            <input type="text" value={profile.business_name || ''} onChange={(e) => setProfile({...profile, business_name: e.target.value})}
              className="w-full border rounded-lg px-3 py-2" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target FBA Days</label>
              <input type="number" value={profile.target_fba_days || 45} onChange={(e) => setProfile({...profile, target_fba_days: parseInt(e.target.value)})}
                className="w-full border rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total Target Days</label>
              <input type="number" value={profile.target_total_days || 180} onChange={(e) => setProfile({...profile, target_total_days: parseInt(e.target.value)})}
                className="w-full border rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Safety Stock Days</label>
              <input type="number" value={profile.safety_stock_days || 14} onChange={(e) => setProfile({...profile, safety_stock_days: parseInt(e.target.value)})}
                className="w-full border rounded-lg px-3 py-2" />
            </div>
          </div>
          <button onClick={saveProfile} disabled={saving}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 disabled:opacity-50">
            <Save className="w-5 h-5" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b"><h2 className="text-lg font-semibold">API Connections</h2></div>
        <div className="divide-y">
          {connections.map(conn => (
            <div key={conn.platform} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${conn.is_connected ? 'bg-green-500' : 'bg-gray-300'}`} />
                <div>
                  <p className="font-medium">{conn.name || conn.platform}</p>
                  <p className="text-xs text-gray-500">
                    {conn.last_sync_at ? `Last sync: ${new Date(conn.last_sync_at).toLocaleString()}` : 'Never synced'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {conn.is_connected && (
                  <button onClick={() => triggerSync(conn.platform)} className="p-2 hover:bg-gray-100 rounded-lg">
                    <RefreshCw className="w-5 h-5" />
                  </button>
                )}
                <span className={`px-2 py-1 rounded text-xs ${conn.is_connected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                  {conn.is_connected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
            </div>
          ))}
          {connections.length === 0 && (
            <div className="p-8 text-center text-gray-500">No connections configured</div>
          )}
        </div>
      </div>
    </div>
  );
}
