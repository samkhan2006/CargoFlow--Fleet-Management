import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationSettingsApi } from '../api/services';
import type { NotificationPreference } from '../types';
import { Bell, Mail, MessageSquare, Smartphone, X } from 'lucide-react';
import { useToast } from './common/Toast';

export const NotificationSettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const { data: prefs, isLoading } = useQuery({
    queryKey: ['notificationPreferences'],
    queryFn: notificationSettingsApi.getPreferences,
    enabled: isOpen,
  });

  const [formData, setFormData] = useState<Partial<NotificationPreference>>({
    email_enabled: true,
    sms_enabled: false,
    whatsapp_enabled: false,
    in_app_enabled: true,
    notify_trip_dispatch: true,
    notify_delays: true,
    notify_breakdowns: true,
    notify_pod: true,
    notify_maintenance: true,
    notify_invoices: true,
  });

  useEffect(() => {
    if (prefs) {
      setFormData(prefs);
    }
  }, [prefs]);

  const updateMutation = useMutation({
    mutationFn: notificationSettingsApi.updatePreferences,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notificationPreferences'] });
      success('Preferences Updated', 'Multi-channel notification settings saved.');
      onClose();
    },
    onError: (err: any) => {
      error('Update Error', err.response?.data?.error || 'Failed to update preferences.');
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-border-theme transition-colors">
        <div className="flex items-center justify-between pb-4 border-b border-border-theme">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-nav-active-bg text-accent-primary rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-primary-text">Notification Preferences</h3>
              <p className="text-xs text-secondary-text">Choose communication channels & automated operational alerts</p>
            </div>
          </div>
          <button onClick={onClose} className="text-secondary-text hover:text-primary-text rounded-full p-1 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-secondary-text">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-accent-primary mb-2" />
            <p className="text-xs">Loading delivery preferences...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 pt-4">
            {/* Delivery Channels */}
            <div>
              <label className="text-xs font-bold text-secondary-text uppercase tracking-wider block mb-2">
                Delivery Channels
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center space-x-3 p-3 rounded-2xl border border-border-theme bg-subtle cursor-pointer hover:border-accent-primary/50 transition">
                  <input
                    type="checkbox"
                    checked={formData.email_enabled}
                    onChange={(e) => setFormData({ ...formData, email_enabled: e.target.checked })}
                    className="rounded text-accent-primary focus:ring-accent-primary h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-bold text-primary-text flex items-center">
                      <Mail className="w-3.5 h-3.5 mr-1 text-secondary-text" />
                      Email
                    </div>
                    <div className="text-[10px] text-secondary-text">SMTP Server delivery</div>
                  </div>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-2xl border border-border-theme bg-subtle cursor-pointer hover:border-accent-primary/50 transition">
                  <input
                    type="checkbox"
                    checked={formData.in_app_enabled}
                    onChange={(e) => setFormData({ ...formData, in_app_enabled: e.target.checked })}
                    className="rounded text-accent-primary focus:ring-accent-primary h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-bold text-primary-text flex items-center">
                      <Bell className="w-3.5 h-3.5 mr-1 text-secondary-text" />
                      In-App
                    </div>
                    <div className="text-[10px] text-secondary-text">Real-time bell popup</div>
                  </div>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-2xl border border-border-theme bg-subtle cursor-pointer hover:border-accent-primary/50 transition">
                  <input
                    type="checkbox"
                    checked={formData.sms_enabled}
                    onChange={(e) => setFormData({ ...formData, sms_enabled: e.target.checked })}
                    className="rounded text-accent-primary focus:ring-accent-primary h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-bold text-primary-text flex items-center">
                      <Smartphone className="w-3.5 h-3.5 mr-1 text-secondary-text" />
                      SMS
                    </div>
                    <div className="text-[10px] text-secondary-text">Twilio / Gateway</div>
                  </div>
                </label>

                <label className="flex items-center space-x-3 p-3 rounded-2xl border border-border-theme bg-subtle cursor-pointer hover:border-accent-primary/50 transition">
                  <input
                    type="checkbox"
                    checked={formData.whatsapp_enabled}
                    onChange={(e) => setFormData({ ...formData, whatsapp_enabled: e.target.checked })}
                    className="rounded text-accent-primary focus:ring-accent-primary h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-bold text-primary-text flex items-center">
                      <MessageSquare className="w-3.5 h-3.5 mr-1 text-secondary-text" />
                      WhatsApp
                    </div>
                    <div className="text-[10px] text-secondary-text">Meta Cloud API</div>
                  </div>
                </label>
              </div>
            </div>

            {/* Event Trigger Subscriptions */}
            <div>
              <label className="text-xs font-bold text-secondary-text uppercase tracking-wider block mb-2">
                Subscribed Alert Events
              </label>
              <div className="space-y-2">
                {[
                  { key: 'notify_trip_dispatch', label: 'Trip Dispatches & Driver Assignments' },
                  { key: 'notify_delays', label: 'Route Delays & Highway Stoppages' },
                  { key: 'notify_breakdowns', label: 'Vehicle Breakdowns & Roadside Incidents' },
                  { key: 'notify_pod', label: 'Proof of Delivery (POD) Confirmations' },
                  { key: 'notify_maintenance', label: 'Preventative Maintenance & Service Due' },
                  { key: 'notify_invoices', label: 'Billing Invoices & Payment Confirmations' },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-border-theme hover:bg-subtle cursor-pointer transition"
                  >
                    <span className="text-xs font-medium text-primary-text">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean((formData as any)[item.key])}
                      onChange={(e) => setFormData({ ...formData, [item.key]: e.target.checked })}
                      className="rounded text-accent-primary focus:ring-accent-primary h-4 w-4"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-border-theme">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-border-theme rounded-xl text-xs font-medium text-secondary-text hover:bg-subtle cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="px-5 py-2 bg-accent-primary hover:opacity-90 text-white rounded-xl text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
