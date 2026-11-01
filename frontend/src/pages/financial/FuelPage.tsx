import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fuelApi, fleetApi, biReportsApi } from '../../api/services';
import type { FuelEntry, Vehicle, Driver } from '../../types';
import {
  Fuel, Plus, Search, AlertTriangle, CheckCircle,
  Gauge, DollarSign, Calendar, Download
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber, formatDate } from '../../i18n';

export const FuelPage: React.FC = () => {
  const { t } = useTranslation(['expenses', 'common']);
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [search, setSearch] = useState('');
  const [daysFilter, setDaysFilter] = useState(30);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [isExporting, setIsExporting] = useState(false);

  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      await biReportsApi.exportFuelCSV();
      success('CSV Export Ready', 'Fuel log downloaded.');
    } catch {
      error('Export Failed', 'Could not export fuel CSV.');
    } finally {
      setIsExporting(false);
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    vehicle: '',
    driver: '',
    fuel_date: new Date().toISOString().split('T')[0],
    odometer_reading: '',
    quantity_litres: '',
    price_per_litre: '94.50',
    fuel_station: 'Indian Oil Depot #12',
    fuel_type: 'diesel',
    is_full_tank: true,
    notes: '',
  });

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['fuelEntries', selectedVehicle],
    queryFn: () => fuelApi.getFuelEntries(selectedVehicle ? { vehicle: selectedVehicle } : {}),
  });

  const { data: summary } = useQuery({
    queryKey: ['fuelFleetSummary', daysFilter],
    queryFn: () => fuelApi.getFleetSummary(daysFilter),
  });

  const { data: vehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: fleetApi.getVehicles,
  });

  const { data: drivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: fleetApi.getDrivers,
  });

  const createMutation = useMutation({
    mutationFn: fuelApi.createFuelEntry,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fuelEntries'] });
      queryClient.invalidateQueries({ queryKey: ['fuelFleetSummary'] });
      setModalOpen(false);
      setFormData({
        vehicle: '',
        driver: '',
        fuel_date: new Date().toISOString().split('T')[0],
        odometer_reading: '',
        quantity_litres: '',
        price_per_litre: '94.50',
        fuel_station: 'Indian Oil Depot #12',
        fuel_type: 'diesel',
        is_full_tank: true,
        notes: '',
      });
      success('Refuelling Logged', 'Fuel record and financial expense entry saved successfully.');
    },
    onError: (err: any) => {
      const msg = err.response?.data?.error || err.response?.data?.message || 'Failed to record refuelling.';
      error('Submission Error', msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.vehicle || !formData.odometer_reading || !formData.quantity_litres || !formData.price_per_litre) {
      error('Validation Error', 'Please complete all required fields.');
      return;
    }

    createMutation.mutate({
      vehicle: formData.vehicle,
      driver: formData.driver || null,
      fuel_date: formData.fuel_date,
      odometer_reading: parseInt(formData.odometer_reading, 10),
      quantity_litres: parseFloat(formData.quantity_litres),
      price_per_litre: parseFloat(formData.price_per_litre),
      fuel_station: formData.fuel_station,
      fuel_type: formData.fuel_type,
      is_full_tank: formData.is_full_tank,
      notes: formData.notes,
    });
  };

  const calculatedTotal = (parseFloat(formData.quantity_litres || '0') * parseFloat(formData.price_per_litre || '0')).toFixed(2);

  const filteredEntries = entries.filter((e) => {
    const term = search.toLowerCase();
    const reg = (e.vehicle_registration || '').toLowerCase();
    const station = (e.fuel_station || '').toLowerCase();
    const num = (e.entry_number || '').toLowerCase();
    return reg.includes(term) || station.includes(term) || num.includes(term);
  });

  const totalPages = Math.ceil(filteredEntries.length / pageSize) || 1;
  const paginatedEntries = filteredEntries.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-500/10 text-teal-700 border border-teal-500/20">
              {t('expenses:fuel_title')}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">{t('expenses:fuel_title')}</h1>
          <p className="text-sm text-slate-500">{t('expenses:fuel_subtitle')}</p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleExportCSV}
            disabled={isExporting}
            className="inline-flex items-center px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 mr-1.5 text-slate-500" />
            {isExporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            {t('expenses:log_fuel')}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Total Fuel Consumed</span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
              <Fuel className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {(summary?.total_litres || 0).toLocaleString()} <span className="text-sm font-normal text-slate-500">Liters</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Last {daysFilter} days across fleet</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Fuel Spend</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            ₹{(summary?.total_spend || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <div className="text-xs text-slate-500 mt-1">Direct expense ledger sync</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Fleet Fuel Economy</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Gauge className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {summary?.fleet_avg_km_per_litre ? `${summary.fleet_avg_km_per_litre.toFixed(2)} km/L` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Avg Cost: {summary?.fleet_avg_cost_per_km ? `₹${summary.fleet_avg_cost_per_km.toFixed(2)}/km` : '—'}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Abnormal Consumption</span>
            <div className={`p-2 rounded-xl ${summary?.abnormal_entries_count ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-2xl font-extrabold mt-2 ${summary?.abnormal_entries_count ? 'text-amber-600' : 'text-slate-900'}`}>
            {summary?.abnormal_entries_count || 0} <span className="text-sm font-normal text-slate-500">Incidents</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Deviation (&lt; 2.2 or &gt; 8.0 km/L)</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search vehicle, station, or entry #..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          />
        </div>

        <div className="flex items-center space-x-3 w-full sm:w-auto">
          <select
            value={selectedVehicle}
            onChange={(e) => {
              setSelectedVehicle(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          >
            <option value="">All Vehicles</option>
            {vehicles.map((v: Vehicle) => (
              <option key={v.id} value={v.id}>
                {v.registration_number} ({v.make} {v.model_name})
              </option>
            ))}
          </select>

          <select
            value={daysFilter}
            onChange={(e) => {
              setDaysFilter(Number(e.target.value));
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
            <option value={365}>Last 1 Year</option>
          </select>
        </div>
      </div>

      {/* Fuel Entries Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 font-semibold text-xs uppercase border-b border-slate-100">
              <tr>
                <th className="py-3.5 px-4">Entry / Date</th>
                <th className="py-3.5 px-4">Vehicle & Driver</th>
                <th className="py-3.5 px-4">Station</th>
                <th className="py-3.5 px-4 text-right">Odometer</th>
                <th className="py-3.5 px-4 text-right">Volume</th>
                <th className="py-3.5 px-4 text-right">Total Cost</th>
                <th className="py-3.5 px-4 text-center">Efficiency (km/L)</th>
                <th className="py-3.5 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mb-2" />
                    <p>Loading refuelling logs...</p>
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Fuel className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-medium text-slate-600">No refuelling records found</p>
                    <p className="text-xs text-slate-400 mt-1">Click "Log Refuelling" to record diesel or petrol purchases.</p>
                  </td>
                </tr>
              ) : (
                paginatedEntries.map((entry: FuelEntry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{entry.entry_number}</div>
                      <div className="text-xs text-slate-400 flex items-center mt-0.5">
                        <Calendar className="w-3 h-3 mr-1" />
                        {formatDate(entry.fuel_date)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {entry.vehicle_registration || 'Vehicle'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {entry.driver_name ? `Driver: ${entry.driver_name}` : 'Unassigned driver'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-slate-900 font-medium">{entry.fuel_station || 'Station'}</div>
                      <div className="text-xs text-slate-400 uppercase tracking-wider">{entry.fuel_type}</div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-medium">
                      {formatNumber(entry.odometer_reading)} km
                      {entry.distance_since_last_refuel ? (
                        <div className="text-xs text-slate-400">+{formatNumber(entry.distance_since_last_refuel)} km</div>
                      ) : null}
                    </td>

                    <td className="py-3.5 px-4 text-right font-medium">
                      {parseFloat(String(entry.quantity_litres)).toFixed(1)} L
                      <div className="text-xs text-slate-400">{formatCurrency(entry.price_per_litre)}/L</div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="font-semibold text-slate-900">
                        {formatCurrency(entry.total_cost)}
                      </div>
                      {entry.cost_per_km ? (
                        <div className="text-xs text-slate-400">₹{parseFloat(String(entry.cost_per_km)).toFixed(2)}/km</div>
                      ) : null}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      {entry.km_per_litre ? (
                        <span className="font-bold text-slate-900">
                          {parseFloat(String(entry.km_per_litre)).toFixed(2)} km/L
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 italic">First tank / pending</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      {entry.is_abnormal_consumption ? (
                        <span
                          title={entry.abnormal_reason}
                          className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"
                        >
                          <AlertTriangle className="w-3 h-3 mr-1 text-amber-500" />
                          Abnormal
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle className="w-3 h-3 mr-1 text-emerald-500" />
                          Normal
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalCount={filteredEntries.length}
          pageSize={pageSize}
          onPageChange={setPage}
          isLoading={isLoading}
        />
      </div>

      {/* Log Refuelling Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Log Refuelling Record</h3>
                <p className="text-xs text-slate-500">Record fuel volume and odometer to automatically track efficiency.</p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-full p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.vehicle}
                    onChange={(e) => setFormData({ ...formData, vehicle: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  >
                    <option value="">Select Vehicle</option>
                    {vehicles.map((v: Vehicle) => (
                      <option key={v.id} value={v.id}>
                        {v.registration_number} ({v.make})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Driver</label>
                  <select
                    value={formData.driver}
                    onChange={(e) => setFormData({ ...formData, driver: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  >
                    <option value="">Select Driver (Optional)</option>
                    {drivers.map((d: Driver) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Refuelling Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.fuel_date}
                    onChange={(e) => setFormData({ ...formData, fuel_date: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Odometer Reading (km) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 54200"
                    value={formData.odometer_reading}
                    onChange={(e) => setFormData({ ...formData, odometer_reading: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quantity (Liters) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 150.00"
                    value={formData.quantity_litres}
                    onChange={(e) => setFormData({ ...formData, quantity_litres: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Price / Liter (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 94.50"
                    value={formData.price_per_litre}
                    onChange={(e) => setFormData({ ...formData, price_per_litre: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Calculated Total</label>
                  <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900">
                    ₹{calculatedTotal}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fuel Station</label>
                  <input
                    type="text"
                    placeholder="e.g. HPCL Highway Plaza"
                    value={formData.fuel_station}
                    onChange={(e) => setFormData({ ...formData, fuel_station: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fuel Type</label>
                  <select
                    value={formData.fuel_type}
                    onChange={(e) => setFormData({ ...formData, fuel_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                  >
                    <option value="diesel">Diesel</option>
                    <option value="petrol">Petrol</option>
                    <option value="cng">CNG</option>
                    <option value="electric">Electric (kWh)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="is_full_tank"
                  checked={formData.is_full_tank}
                  onChange={(e) => setFormData({ ...formData, is_full_tank: e.target.checked })}
                  className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                />
                <label htmlFor="is_full_tank" className="text-xs text-slate-700 font-medium">
                  Full Tank (Required for accurate consecutive km/L calculation)
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Receipt Ref</label>
                <textarea
                  rows={2}
                  placeholder="Optional notes or receipt tracking number"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-xs transition-colors disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Saving...' : 'Record Refuelling'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
