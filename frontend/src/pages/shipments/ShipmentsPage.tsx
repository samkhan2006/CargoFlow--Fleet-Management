import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { shipmentsApi, customersApi, tripsApi } from '../../api/services';
import type { Shipment, Customer, Trip } from '../../types';
import {
  Package, Users, Plus, Search, ExternalLink, Copy, X
} from 'lucide-react';
import { useToast } from '../../components/common/Toast';
import { TableSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';

export const ShipmentsPage: React.FC = () => {
  const { t } = useTranslation(['trips', 'common', 'navigation']);
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [activeTab, setActiveTab] = useState<'shipments' | 'customers'>('shipments');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [shipmentPage, setShipmentPage] = useState(1);
  const [customerPage, setCustomerPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [createShipmentModal, setCreateShipmentModal] = useState(false);
  const [createCustomerModal, setCreateCustomerModal] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);

  // Form states
  const [shipmentForm, setShipmentForm] = useState({
    customer: '',
    trip: '',
    origin_name: '',
    destination_name: '',
    package_description: '',
    weight_kg: '100',
    quantity: 1,
    delivery_instructions: '',
  });

  const [customerForm, setCustomerForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    city: '',
    address: '',
    gst_number: '',
  });

  // Queries
  const { data: shipments = [], isLoading: shipmentsLoading } = useQuery({
    queryKey: ['shipments'],
    queryFn: () => shipmentsApi.getShipments(),
  });

  const { data: customers = [], isLoading: customersLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.getCustomers(),
  });

  const { data: trips = [] } = useQuery({
    queryKey: ['activeTripsForShipment'],
    queryFn: () => tripsApi.getTrips(),
  });

  // Mutations
  const createShipmentMutation = useMutation({
    mutationFn: () =>
      shipmentsApi.createShipment({
        tracking_number: `SHP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        customer: shipmentForm.customer,
        trip: shipmentForm.trip || null,
        origin_name: shipmentForm.origin_name,
        destination_name: shipmentForm.destination_name,
        package_description: shipmentForm.package_description,
        weight_kg: Number(shipmentForm.weight_kg),
        quantity: Number(shipmentForm.quantity),
        delivery_instructions: shipmentForm.delivery_instructions,
        status: shipmentForm.trip ? 'in_transit' : 'booked',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      setCreateShipmentModal(false);
      setShipmentForm({
        customer: '',
        trip: '',
        origin_name: '',
        destination_name: '',
        package_description: '',
        weight_kg: '100',
        quantity: 1,
        delivery_instructions: '',
      });
      success('Shipment Manifested', 'New consignment booked and tracking token generated.');
    },
    onError: (err: any) => {
      error('Creation Error', err.response?.data?.detail || 'Failed to manifest shipment.');
    },
  });

  const createCustomerMutation = useMutation({
    mutationFn: () => customersApi.createCustomer(customerForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setCreateCustomerModal(false);
      setCustomerForm({
        name: '',
        contact_person: '',
        phone: '',
        email: '',
        city: '',
        address: '',
        gst_number: '',
      });
      success('Customer Added', 'Customer client profile created.');
    },
    onError: (err: any) => {
      error('Customer Error', err.response?.data?.detail || 'Failed to add customer.');
    },
  });

  const copyTrackingLink = (token: string) => {
    const origin = window.location.origin;
    const url = `${origin}/track/${token}`;
    navigator.clipboard.writeText(url);
    success('Link Copied', 'Customer public tracking link copied to clipboard.');
  };

  const filteredShipments = shipments.filter((s: Shipment) => {
    const matchesSearch =
      s.tracking_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.customer_name && s.customer_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      s.destination_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.package_description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = !statusFilter || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredCustomers = customers.filter((c: Customer) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.contact_person.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.city.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const shipmentTotalPages = Math.ceil(filteredShipments.length / pageSize) || 1;
  const paginatedShipments = filteredShipments.slice((shipmentPage - 1) * pageSize, shipmentPage * pageSize);

  const customerTotalPages = Math.ceil(filteredCustomers.length / pageSize) || 1;
  const paginatedCustomers = filteredCustomers.slice((customerPage - 1) * pageSize, customerPage * pageSize);

  return (
    <div className="space-y-6">
      {/* Forma PageHeader */}
      <PageHeader
        tag="CARGO CONSIGNMENTS"
        title={t('navigation:shipments_customers', 'Shipments & Customers')}
        description="Book consignments, assign to trips, track milestones, and share secure public tracking links with customers."
        actions={
          activeTab === 'shipments' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateShipmentModal(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('trips:new_trip', 'Manifest Shipment')}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreateCustomerModal(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {t('common:create', 'Add Customer')}
            </Button>
          )
        }
      />

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-border-theme text-xs font-bold">
        <button
          onClick={() => setActiveTab('shipments')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'shipments'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>{t('navigation:shipments_customers')} ({shipments.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('customers')}
          className={`pb-3 px-3 transition flex items-center space-x-1.5 border-b-2 cursor-pointer ${
            activeTab === 'customers'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary-text hover:text-primary-text'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Customer Accounts ({customers.length})</span>
        </button>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="h-4 w-4 absolute left-3 top-3 text-secondary-text" />
          <input
            type="text"
            placeholder={activeTab === 'shipments' ? 'Search by tracking #, customer, cargo...' : 'Search customers...'}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setShipmentPage(1);
              setCustomerPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 bg-subtle border border-border-theme text-primary-text placeholder:text-secondary-text rounded-xl text-xs focus:ring-2 focus:ring-accent focus:outline-hidden"
          />
        </div>

        {activeTab === 'shipments' && (
          <div className="flex items-center space-x-1 text-xs">
            <span className="text-secondary-text font-semibold mr-1">Status:</span>
            {['', 'booked', 'in_transit', 'delivered'].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st);
                  setShipmentPage(1);
                }}
                className={`px-3 py-1 rounded-lg font-bold transition capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-accent text-white shadow-xs'
                    : 'bg-surface border border-border-theme text-secondary-text hover:bg-subtle'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab 1: Shipments Table */}
      {activeTab === 'shipments' && (
        <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
          {shipmentsLoading ? (
            <TableSkeleton rows={5} columns={6} />
          ) : filteredShipments.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Package}
                title="No consignments found"
                description="Book a new shipment manifest or connect packages to transport corridor trips."
                actionText="Book Shipment"
                onAction={() => setCreateShipmentModal(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                  <tr>
                    <th className="px-6 py-4">Tracking #</th>
                    <th className="px-6 py-4">Customer & Cargo</th>
                    <th className="px-6 py-4">Corridor (Origin ➔ Dest)</th>
                    <th className="px-6 py-4">Weight / Qty</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-theme text-primary-text">
                  {paginatedShipments.map((s: Shipment) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedShipment(s)}
                      className="hover:bg-subtle/50 transition cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="font-mono font-bold text-primary-text flex items-center space-x-1.5">
                          <Package className="h-3.5 w-3.5 text-accent" />
                          <span>{s.tracking_number}</span>
                        </div>
                        <div className="text-[11px] text-secondary-text">
                          {formatDate(s.created_at)}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-primary-text">{s.customer_name || 'Standard Consignee'}</div>
                        <div className="text-secondary-text text-[11px] truncate max-w-xs">{s.package_description}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-primary-text flex items-center space-x-1">
                          <span>{s.origin_name}</span>
                          <span className="text-secondary-text">➔</span>
                          <span>{s.destination_name}</span>
                        </div>
                        {s.trip_number && (
                          <div className="text-[11px] text-accent font-medium">Trip: {s.trip_number}</div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-primary-text">{s.weight_kg} kg</div>
                        <div className="text-secondary-text text-[11px]">{s.quantity} package(s)</div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            s.status === 'delivered'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : s.status === 'in_transit' || s.status === 'out_for_delivery'
                              ? 'bg-accent/10 text-accent border border-accent/20'
                              : 'bg-subtle text-secondary-text border border-border-theme'
                          }`}
                        >
                          {s.status_display || s.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => copyTrackingLink(s.public_tracking_token)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-subtle hover:bg-border-theme text-primary-text transition cursor-pointer"
                            title="Copy customer tracking URL"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Share Link</span>
                          </button>
                          <a
                            href={`/track/${s.public_tracking_token}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-secondary-text hover:text-accent rounded-lg transition"
                            title="Open tracking page"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filteredShipments.length > 0 && (
            <div className="border-t border-border-theme p-4">
              <Pagination
                currentPage={shipmentPage}
                totalPages={shipmentTotalPages}
                totalCount={filteredShipments.length}
                pageSize={pageSize}
                onPageChange={setShipmentPage}
                isLoading={shipmentsLoading}
              />
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Customers Table */}
      {activeTab === 'customers' && (
        <div className="bg-surface rounded-3xl border border-border-theme shadow-xs overflow-hidden">
          {customersLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : filteredCustomers.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title="No customer accounts yet"
                description="Add corporate clients to manifest recurring freight dispatches."
                actionText="Add Customer"
                onAction={() => setCreateCustomerModal(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-subtle text-secondary-text uppercase font-semibold border-b border-border-theme">
                  <tr>
                    <th className="px-6 py-4">Customer Client</th>
                    <th className="px-6 py-4">Contact Person</th>
                    <th className="px-6 py-4">City / Region</th>
                    <th className="px-6 py-4">GST / Tax ID</th>
                    <th className="px-6 py-4 text-right">Shipments Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-theme text-primary-text">
                  {paginatedCustomers.map((c: Customer) => (
                    <tr key={c.id} className="hover:bg-subtle/50 transition">
                      <td className="px-6 py-4">
                        <div className="font-bold text-primary-text">{c.name}</div>
                        <div className="text-secondary-text text-[11px]">{c.email || '—'}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-primary-text">{c.contact_person || '—'}</div>
                        <div className="text-secondary-text text-[11px]">{c.phone || '—'}</div>
                      </td>
                      <td className="px-6 py-4 text-secondary-text">{c.city || '—'}</td>
                      <td className="px-6 py-4 font-mono uppercase text-secondary-text">{c.gst_number || '—'}</td>
                      <td className="px-6 py-4 text-right font-bold text-accent">
                        {c.shipments_count || 0} shipments
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filteredCustomers.length > 0 && (
            <div className="border-t border-border-theme p-4">
              <Pagination
                currentPage={customerPage}
                totalPages={customerTotalPages}
                totalCount={filteredCustomers.length}
                pageSize={pageSize}
                onPageChange={setCustomerPage}
                isLoading={customersLoading}
              />
            </div>
          )}
        </div>
      )}

      {/* Modal: Book Shipment */}
      {createShipmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-border-theme space-y-4">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-accent/10 text-accent rounded-xl">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-primary-text">Book Shipment Manifest</h3>
                  <p className="text-xs text-secondary-text">Create consignee parcel and generate public tracking token</p>
                </div>
              </div>
              <button
                onClick={() => setCreateShipmentModal(false)}
                className="text-secondary-text hover:text-primary-text p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createShipmentMutation.mutate();
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-secondary-text mb-1">Customer / Consignee *</label>
                <select
                  required
                  value={shipmentForm.customer}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, customer: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                >
                  <option value="">Select customer client...</option>
                  {customers.map((c: Customer) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.city ? `(${c.city})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Origin Terminal *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mumbai Logistics Park"
                    value={shipmentForm.origin_name}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, origin_name: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Destination Address *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pune Distribution Hub"
                    value={shipmentForm.destination_name}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, destination_name: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">Cargo Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5 Pallets Industrial Pump Valves"
                  value={shipmentForm.package_description}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, package_description: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    min="1"
                    value={shipmentForm.weight_kg}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, weight_kg: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Packages Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={shipmentForm.quantity}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Assign to Trip</label>
                  <select
                    value={shipmentForm.trip}
                    onChange={(e) => setShipmentForm({ ...shipmentForm, trip: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  >
                    <option value="">Unassigned</option>
                    {trips.map((t: Trip) => (
                      <option key={t.id} value={t.id}>
                        {t.trip_number} ({t.origin_name} ➔ {t.destination_name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">Delivery Instructions</label>
                <textarea
                  rows={2}
                  placeholder="Gate pass required, verify consignee ID upon delivery"
                  value={shipmentForm.delivery_instructions}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, delivery_instructions: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setCreateShipmentModal(false)}
                  className="px-4 py-2 rounded-xl font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createShipmentMutation.isPending || !shipmentForm.customer}
                  className="px-5 py-2 rounded-xl font-bold bg-accent hover:bg-accent/90 text-white transition shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {createShipmentMutation.isPending ? 'Manifesting...' : 'Book Consignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Customer */}
      {createCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-2xl border border-border-theme space-y-4">
            <div className="flex items-center justify-between border-b border-border-theme pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 bg-accent/10 text-accent rounded-xl">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-primary-text">Add Customer Account</h3>
                  <p className="text-xs text-secondary-text">Register new shipping client in directory</p>
                </div>
              </div>
              <button
                onClick={() => setCreateCustomerModal(false)}
                className="text-secondary-text hover:text-primary-text p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCustomerMutation.mutate();
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-secondary-text mb-1">Company / Client Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bharat Heavy Electricals Ltd"
                  value={customerForm.name}
                  onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Contact Person</label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Nair"
                    value={customerForm.contact_person}
                    onChange={(e) => setCustomerForm({ ...customerForm, contact_person: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-secondary-text mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="logistics@bhel.in"
                    value={customerForm.email}
                    onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-bold text-secondary-text mb-1">City</label>
                  <input
                    type="text"
                    placeholder="e.g. Pune"
                    value={customerForm.city}
                    onChange={(e) => setCustomerForm({ ...customerForm, city: e.target.value })}
                    className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-secondary-text mb-1">GST Identification Number</label>
                <input
                  type="text"
                  placeholder="27AABCU9603R1ZM"
                  value={customerForm.gst_number}
                  onChange={(e) => setCustomerForm({ ...customerForm, gst_number: e.target.value })}
                  className="w-full px-3 py-2 bg-subtle border border-border-theme text-primary-text rounded-xl focus:ring-2 focus:ring-accent text-xs uppercase focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-border-theme">
                <button
                  type="button"
                  onClick={() => setCreateCustomerModal(false)}
                  className="px-4 py-2 rounded-xl font-bold text-secondary-text hover:bg-subtle hover:text-primary-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCustomerMutation.isPending || !customerForm.name}
                  className="px-5 py-2 rounded-xl font-bold bg-accent hover:bg-accent/90 text-white transition shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {createCustomerMutation.isPending ? 'Saving...' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shipment Inspection Slide-Over */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setSelectedShipment(null)} />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-surface border-l border-border-theme shadow-2xl flex flex-col p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-border-theme pb-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-secondary-text">Consignment Details</span>
                  <h3 className="text-base font-extrabold text-primary-text font-mono">{selectedShipment.tracking_number}</h3>
                </div>
                <button onClick={() => setSelectedShipment(null)} className="text-secondary-text hover:text-primary-text p-1 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                  <span className="text-secondary-text font-medium">Customer:</span>
                  <div className="font-bold text-primary-text text-sm">{selectedShipment.customer_name}</div>
                </div>

                <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                  <span className="text-secondary-text font-medium">Route Corridor:</span>
                  <div className="font-bold text-primary-text">{selectedShipment.origin_name} ➔ {selectedShipment.destination_name}</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 bg-subtle rounded-2xl border border-border-theme/40">
                    <span className="text-secondary-text">Status:</span>
                    <div className="font-bold text-accent uppercase mt-0.5">{selectedShipment.status}</div>
                  </div>
                  <div className="p-3 bg-subtle rounded-2xl border border-border-theme/40">
                    <span className="text-secondary-text">Weight & Qty:</span>
                    <div className="font-bold text-primary-text mt-0.5">{selectedShipment.weight_kg} kg ({selectedShipment.quantity} pcs)</div>
                  </div>
                </div>

                <div className="p-3 bg-subtle rounded-2xl space-y-1 border border-border-theme/40">
                  <span className="text-secondary-text font-medium">Cargo Description:</span>
                  <p className="text-primary-text">{selectedShipment.package_description}</p>
                </div>

                {selectedShipment.delivery_instructions && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl space-y-1 text-amber-800 dark:text-amber-300">
                    <span className="font-bold text-[11px] text-amber-700 dark:text-amber-400">Special Instructions:</span>
                    <p className="text-[11px]">{selectedShipment.delivery_instructions}</p>
                  </div>
                )}

                <div className="pt-2 border-t border-border-theme flex items-center justify-between">
                  <button
                    onClick={() => copyTrackingLink(selectedShipment.public_tracking_token)}
                    className="w-full py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-xs"
                  >
                    <Copy className="h-4 w-4" />
                    <span>Copy Customer Tracking Link</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
