'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import './admin-dashboard.css';

const ADMIN_PAGE_SIZE = 5;

const money = (value) => Number(value || 0).toLocaleString('en-UG');
const currentMonthKey = () => monthKey(new Date());

function getPage(items, requestedPage) {
  const pageCount = Math.max(1, Math.ceil(items.length / ADMIN_PAGE_SIZE));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const firstIndex = (page - 1) * ADMIN_PAGE_SIZE;
  return {
    items: items.slice(firstIndex, firstIndex + ADMIN_PAGE_SIZE),
    page,
    pageCount,
    firstIndex,
    lastIndex: Math.min(firstIndex + ADMIN_PAGE_SIZE, items.length),
    total: items.length,
  };
}

function Pagination({ label, pageData, onPageChange }) {
  if (!pageData.total) return null;

  return (
    <nav className="admin-pagination" aria-label={label}>
      <span className="admin-pagination-count">
        Showing {pageData.firstIndex + 1}-{pageData.lastIndex} of {pageData.total}
      </span>
      <div className="admin-pagination-controls">
        <button
          type="button"
          className="admin-pagination-button"
          disabled={pageData.page === 1}
          onClick={() => onPageChange(pageData.page - 1)}
        >
          Previous
        </button>
        <span className="admin-pagination-current" aria-current="page">
          Page {pageData.page} of {pageData.pageCount}
        </span>
        <button
          type="button"
          className="admin-pagination-button"
          disabled={pageData.page === pageData.pageCount}
          onClick={() => onPageChange(pageData.page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}

function monthKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  return year && month ? `${year}-${month}` : '';
}

function monthLabel(key) {
  if (!key) return '';
  return new Date(`${key}-01T12:00:00`).toLocaleDateString('en-UG', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Kampala',
  });
}

function paymentStatusLabel(status) {
  if (status === 'successful') return 'Confirmed';
  if (status === 'failed') return 'Failed';
  return 'Pending';
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Kampala',
  });
}

function ageLabel(value) {
  if (!value) return 'Waiting for an update';
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return 'Waiting for an update';
  const days = Math.max(0, Math.floor((Date.now() - timestamp) / 86400000));
  if (!days) return 'Today';
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export default function AdminDashboard({ units = [], payments = [], dataError = '', onLogout, onRefresh }) {
  const [view, setView] = useState('overview');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState(currentMonthKey);
  const [attentionPage, setAttentionPage] = useState(1);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [unitsPage, setUnitsPage] = useState(1);
  const [expandedReference, setExpandedReference] = useState(null);
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [openUnitMenuId, setOpenUnitMenuId] = useState(null);
  const [editPrice, setEditPrice] = useState('');
  const [editTenant, setEditTenant] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantPhone, setNewTenantPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') === 'payments') {
      setView('payments');
    }
  }, []);

  useEffect(() => {
    if (!isAddModalOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) {
        setIsAddModalOpen(false);
        setActionError('');
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAddModalOpen, saving]);

  const thisMonth = currentMonthKey();
  const thisMonthLabel = monthLabel(thisMonth);
  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [payments]
  );
  const unitStatuses = useMemo(() => {
    const statuses = new Map();
    for (const unit of units) {
      const currentPayments = payments.filter(
        (payment) => payment.unitId === unit.id && payment.months?.includes(thisMonthLabel)
      );
      const successful = currentPayments.find((payment) => payment.status === 'successful');
      const pending = currentPayments.find((payment) => payment.status === 'pending');
      statuses.set(unit.id, {
        status: successful ? 'successful' : pending ? 'pending' : 'unpaid',
        payment: successful || pending || currentPayments[0] || null,
      });
    }
    return statuses;
  }, [units, payments, thisMonthLabel]);

  const totals = useMemo(() => {
    const result = {
      expected: 0,
      confirmed: 0,
      pending: 0,
      unpaid: 0,
      confirmedUnits: 0,
      pendingUnits: 0,
      unpaidUnits: 0,
    };
    for (const unit of units) {
      const rent = Number(unit.price) || 0;
      const status = unitStatuses.get(unit.id)?.status;
      result.expected += rent;
      if (status === 'successful') {
        result.confirmed += rent;
        result.confirmedUnits += 1;
      } else if (status === 'pending') {
        result.pending += rent;
        result.pendingUnits += 1;
      } else {
        result.unpaid += rent;
        result.unpaidUnits += 1;
      }
    }
    return result;
  }, [units, unitStatuses]);

  const monthOptions = useMemo(() => {
    const months = new Set(payments.map((payment) => monthKey(payment.createdAt)).filter(Boolean));
    months.add(thisMonth);
    return [...months].sort().reverse();
  }, [payments, thisMonth]);
  const collectionPercent = totals.expected
    ? Math.min(100, Math.round((totals.confirmed / totals.expected) * 100))
    : 0;

  const filteredPayments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sortedPayments.filter((payment) => {
      const matchesStatus = statusFilter === 'all' || payment.status === statusFilter;
      const matchesMonth = !monthFilter || monthKey(payment.createdAt) === monthFilter;
      const reference = `TXN-${String(payment.reference || '').slice(0, 8)}`.toLowerCase();
      const matchesSearch = !term || [
        payment.tenantName,
        payment.unitName,
        payment.reference,
        reference,
      ].some((value) => String(value || '').toLowerCase().includes(term));
      return matchesStatus && matchesMonth && matchesSearch;
    });
  }, [sortedPayments, search, statusFilter, monthFilter]);

  const attentionUnits = useMemo(
    () => units
      .filter((unit) => unitStatuses.get(unit.id)?.status !== 'successful')
      .sort((a, b) => {
        const aPending = unitStatuses.get(a.id)?.status === 'pending' ? 0 : 1;
        const bPending = unitStatuses.get(b.id)?.status === 'pending' ? 0 : 1;
        return aPending - bPending;
      }),
    [units, unitStatuses]
  );
  const attentionPageData = getPage(attentionUnits, attentionPage);
  const paymentPageData = getPage(filteredPayments, paymentsPage);
  const unitPageData = getPage(units, unitsPage);

  const openPayments = (term = '') => {
    setSearch(term);
    setPaymentsPage(1);
    setView('payments');
  };

  const togglePaymentDetails = (reference) => {
    setExpandedReference((current) => current === reference ? null : reference);
  };

  const beginEdit = (unit) => {
    setOpenUnitMenuId(null);
    setEditingUnitId(unit.id);
    setEditPrice(String(unit.price));
    setEditTenant(unit.tenant && unit.tenant !== 'N/A' ? unit.tenant : '');
    setActionError('');
  };

  const submitUnit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setActionError('');
    try {
      const tenantName = newTenantName.trim();
      const tenantPhone = newTenantPhone.trim();
      const tenant = tenantName
        ? `${tenantName}${tenantPhone ? ` (${tenantPhone})` : ''}`
        : tenantPhone || 'N/A';
      const response = await fetch('/api/admin/units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          location: newLocation,
          price: Number(newPrice),
          tenant,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not save the unit.');
      setNewName('');
      setNewLocation('');
      setNewPrice('');
      setNewTenantName('');
      setNewTenantPhone('');
      setIsAddModalOpen(false);
      await onRefresh();
    } catch (error) {
      setActionError(error.message || 'Could not save the unit.');
    } finally {
      setSaving(false);
    }
  };

  const saveUnit = async (event, unitId) => {
    event.preventDefault();
    setSaving(true);
    setActionError('');
    try {
      const response = await fetch(`/api/admin/units/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ price: Number(editPrice), tenant: editTenant.trim() || 'N/A' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not update the unit.');
      setEditingUnitId(null);
      await onRefresh();
    } catch (error) {
      setActionError(error.message || 'Could not update the unit.');
    } finally {
      setSaving(false);
    }
  };

  const removeUnit = async (unit) => {
    setOpenUnitMenuId(null);
    if (!window.confirm(`Delete ${unit.name}? Past payment records are kept.`)) return;
    setSaving(true);
    setActionError('');
    try {
      const response = await fetch(`/api/admin/units/${encodeURIComponent(unit.id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not remove the unit.');
      await onRefresh();
    } catch (error) {
      setActionError(error.message || 'Could not remove the unit.');
    } finally {
      setSaving(false);
    }
  };

  const exportPayments = () => {
    const rows = [
      ['Tenant', 'Unit', 'Method', 'Date', 'Amount (UGX)', 'Status', 'Transaction ID'],
      ...filteredPayments.map((payment) => [
        payment.tenantName,
        payment.unitName,
        payment.network,
        payment.createdAt,
        payment.amount,
        paymentStatusLabel(payment.status),
        `TXN-${String(payment.reference || '').slice(0, 8).toUpperCase()}`,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `beverly-payments-${monthFilter || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pageTitle = view === 'overview'
    ? thisMonthLabel
    : view === 'payments'
      ? 'Payments'
      : `Units (${units.length})`;
  const openAddUnitModal = () => {
    setActionError('');
    setView('units');
    setIsAddModalOpen(true);
  };
  const closeAddUnitModal = () => {
    if (saving) return;
    setIsAddModalOpen(false);
    setActionError('');
  };

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="admin-brand">Beverly Kiko<br />Housing</div>
        <nav className="admin-side-nav" aria-label="Landlord navigation">
          {[
            ['overview', 'Overview'],
            ['payments', 'Payments'],
            ['units', 'Units and tenants'],
          ].map(([key, label]) => (
            <button key={key} className={view === key ? 'active' : ''} onClick={() => setView(key)}>
              {label}
            </button>
          ))}
        </nav>
        <button className="admin-logout" onClick={onLogout}>Log out</button>
      </aside>

      <main className="admin-main">
        <header className="admin-page-header">
          <h1>{pageTitle}</h1>
          <div className="admin-header-actions">
            <Link href="/" className="admin-outline-button">Back to payment page</Link>
            {view !== 'payments' ? (
              <button className="admin-primary-button" onClick={openAddUnitModal}>Add unit</button>
            ) : (
              <button className="admin-outline-button" onClick={exportPayments}>Export CSV</button>
            )}
          </div>
        </header>

        {dataError && <div className="admin-error" role="alert">{dataError}</div>}
        {actionError && !isAddModalOpen && <div className="admin-error" role="alert">{actionError}</div>}

        {view === 'overview' && (
          <>
            <section className="admin-mobile-summary">
              <span>Collected in {thisMonthLabel}</span>
              <strong>UGX {money(totals.confirmed)}</strong>
              <span>of {money(totals.expected)} expected</span>
              <div className="admin-progress-track" role="progressbar" aria-valuenow={collectionPercent} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${collectionPercent}%` }} />
              </div>
            </section>
            <section className="admin-summary-grid" aria-label={`${thisMonthLabel} rent summary`}>
              <article className="admin-summary-card">
                <span>Expected rent</span>
                <strong>UGX {money(totals.expected)}</strong>
                <small>{units.length} units</small>
              </article>
              <article className="admin-summary-card">
                <span>Confirmed</span>
                <strong className="confirmed-text">UGX {money(totals.confirmed)}</strong>
                <small>{totals.confirmedUnits} units</small>
              </article>
              <article className="admin-summary-card">
                <span>Pending</span>
                <strong className="pending-text">UGX {money(totals.pending)}</strong>
                <small>{totals.pendingUnits} units</small>
              </article>
              <article className="admin-summary-card admin-summary-wide">
                <span>Not paid</span>
                <strong className="unpaid-text">UGX {money(totals.unpaid)}</strong>
                <small>{totals.unpaidUnits} units</small>
              </article>
            </section>

            <section className="admin-overview-grid">
              <article className="admin-panel admin-attention">
                <h2>Needs your attention</h2>
                {attentionUnits.length === 0 ? (
                  <p className="admin-empty">All units are confirmed for {thisMonthLabel}.</p>
                ) : attentionPageData.items.map((unit) => {
                  const record = unitStatuses.get(unit.id);
                  const isPending = record?.status === 'pending';
                  const tenant = unit.tenant && unit.tenant !== 'N/A' ? unit.tenant : 'Tenant not recorded';
                  return (
                    <div className="admin-attention-row" key={unit.id}>
                      <div>
                        <strong>{unit.name} {isPending ? 'payment still pending' : 'has not paid'}</strong>
                        <span>
                          {isPending
                            ? `${tenant}, UGX ${money(unit.price)}, sent ${ageLabel(record.payment?.createdAt)}`
                            : tenant}
                        </span>
                      </div>
                      <button
                        className="admin-outline-button"
                        onClick={() => isPending
                          ? openPayments(unit.name)
                          : (setView('units'), beginEdit(unit))}
                      >
                        {isPending ? 'Check status' : 'Edit unit'}
                      </button>
                    </div>
                  );
                })}
                <Pagination
                  label="Attention items pages"
                  pageData={attentionPageData}
                  onPageChange={setAttentionPage}
                />
              </article>

              <article className="admin-panel admin-recent">
                <h2>Recent activity</h2>
                {sortedPayments.slice(0, 4).length === 0 ? (
                  <p className="admin-empty">No payment activity yet.</p>
                ) : sortedPayments.slice(0, 4).map((payment) => (
                  <div className="admin-recent-row" key={payment.reference}>
                    <strong>{payment.unitName} · UGX {money(payment.amount)}</strong>
                    <span className={`admin-activity-${payment.status}`}>
                      {paymentStatusLabel(payment.status)} {payment.status === 'pending' ? `for ${ageLabel(payment.createdAt)}` : ageLabel(payment.paidAt || payment.createdAt).toLowerCase()}
                    </span>
                  </div>
                ))}
                <button className="admin-text-button" onClick={() => openPayments()}>View all payments</button>
              </article>
            </section>
          </>
        )}

        {view === 'payments' && (
          <section className="admin-payments-view">
            <div className="admin-payment-filters">
              <input
                type="search"
                aria-label="Search payments"
                placeholder="Search tenant, unit or TXN ID"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPaymentsPage(1);
                }}
              />
              <select
                aria-label="Filter by payment status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPaymentsPage(1);
                }}
              >
                <option value="all">All statuses</option>
                <option value="successful">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
              <select
                aria-label="Filter by month"
                value={monthFilter}
                onChange={(event) => {
                  setMonthFilter(event.target.value);
                  setPaymentsPage(1);
                }}
              >
                <option value="">All months</option>
                {monthOptions.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
              </select>
            </div>

            <div className="admin-table-wrap">
              <table className="admin-payments-table">
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>Unit</th>
                    <th>Method</th>
                    <th>Date</th>
                    <th className="amount-cell">Amount (UGX)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentPageData.items.map((payment) => (
                    <React.Fragment key={payment.reference}>
                      <tr
                        className="admin-payment-row"
                        tabIndex={0}
                        aria-label={`Payment details for ${payment.tenantName}`}
                        onClick={() => togglePaymentDetails(payment.reference)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            togglePaymentDetails(payment.reference);
                          }
                        }}
                        aria-expanded={expandedReference === payment.reference}
                      >
                        <td>{payment.tenantName}</td>
                        <td>{payment.unitName}</td>
                        <td>{String(payment.network || '').replace(/(?: Mobile)? Money$/, '') || '—'}</td>
                        <td>{formatDate(payment.createdAt)}</td>
                        <td className="amount-cell">{money(payment.amount)}</td>
                        <td><span className={`admin-status admin-status-${payment.status}`}>{paymentStatusLabel(payment.status)}</span></td>
                      </tr>
                      {expandedReference === payment.reference && (
                        <tr className="admin-payment-details">
                          <td colSpan={6}>
                            <span>{payment.tenantPhone}</span>
                            <span>{payment.tenantEmail}</span>
                            <span>TXN-{String(payment.reference || '').slice(0, 8).toUpperCase()}</span>
                            {payment.failureReason && <span className="unpaid-text">{payment.failureReason}</span>}
                            {payment.status === 'successful' && (
                              <div className="admin-payment-detail-actions">
                                <Link
                                  className="admin-payment-receipt-link"
                                  href={`/admin/receipt/${encodeURIComponent(payment.reference)}`}
                                >
                                  View / print receipt
                                </Link>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                  {filteredPayments.length === 0 && (
                    <tr><td className="admin-no-results" colSpan={6}>No payments match these filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              label="Payment pages"
              pageData={paymentPageData}
              onPageChange={setPaymentsPage}
            />
            <p className="admin-table-hint">Select a row to see its details and open the receipt for confirmed payments.</p>
          </section>
        )}

        {view === 'units' && (
          <section className="admin-unit-list">
            <div className="admin-unit-grid">
              {unitPageData.items.map((unit) => {
                const status = unitStatuses.get(unit.id)?.status || 'unpaid';
                return (
                  <article className="admin-unit-card" key={unit.id}>
                    <div className="admin-unit-row-main">
                      <div className="admin-unit-summary">
                        <h2>{unit.name}</h2>
                        <p>{unit.tenant && unit.tenant !== 'N/A' ? unit.tenant : 'Tenant not recorded'}</p>
                        <p>{unit.location} · UGX {money(unit.price)} / month</p>
                      </div>
                      <div className="admin-unit-row-actions">
                        <span className={`admin-status admin-status-${status}`}>
                          {status === 'successful' ? 'Paid' : status === 'pending' ? 'Pending' : 'Not paid'}
                        </span>
                        {editingUnitId !== unit.id && (
                          <div
                            className="admin-unit-menu-wrap"
                            onBlur={(event) => {
                              if (!event.currentTarget.contains(event.relatedTarget)) setOpenUnitMenuId(null);
                            }}
                          >
                            <button
                              className="admin-unit-menu-trigger"
                              type="button"
                              aria-label={`Actions for ${unit.name}`}
                              aria-haspopup="menu"
                              aria-expanded={openUnitMenuId === unit.id}
                              onClick={() => setOpenUnitMenuId((current) => current === unit.id ? null : unit.id)}
                            >
                              ⋯
                            </button>
                            {openUnitMenuId === unit.id && (
                              <div className="admin-unit-menu" role="menu">
                                <button type="button" role="menuitem" onClick={() => beginEdit(unit)}>Edit</button>
                                <button type="button" role="menuitem" onClick={() => removeUnit(unit)}>Delete</button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {editingUnitId === unit.id ? (
                      <form className="admin-edit-form" onSubmit={(event) => saveUnit(event, unit.id)}>
                        <label>
                          Monthly rent (UGX)
                          <input type="number" min="500" step="1" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} required />
                        </label>
                        <label>
                          Tenant name and phone (optional)
                          <input type="text" value={editTenant} onChange={(event) => setEditTenant(event.target.value)} placeholder="Tenant name (+256...)" />
                        </label>
                        <div className="admin-card-actions">
                          <button className="admin-primary-button" type="submit" disabled={saving}>Save</button>
                          <button className="admin-outline-button" type="button" onClick={() => setEditingUnitId(null)} disabled={saving}>Cancel</button>
                        </div>
                      </form>
                    ) : null}
                  </article>
                );
              })}
              {units.length === 0 && <p className="admin-empty">No units have been added yet.</p>}
            </div>
            <Pagination
              label="Unit pages"
              pageData={unitPageData}
              onPageChange={setUnitsPage}
            />
          </section>
        )}
      </main>

      {isAddModalOpen && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAddUnitModal();
          }}
        >
          <section className="admin-add-unit-panel admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-add-unit-title">
            <header className="admin-modal-header">
              <h2 id="admin-add-unit-title">Add unit</h2>
              <button
                type="button"
                className="admin-modal-close"
                aria-label="Close add unit form"
                disabled={saving}
                onClick={closeAddUnitModal}
              >
                ×
              </button>
            </header>
            {actionError && <div className="admin-error" role="alert">{actionError}</div>}
            <form onSubmit={submitUnit}>
              <label>
                Unit number or name
                <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Unit 8" required />
              </label>
              <label>
                Location
                <input value={newLocation} onChange={(event) => setNewLocation(event.target.value)} placeholder="e.g. Kololo" />
              </label>
              <label>
                Monthly rent (UGX)
                <input type="number" min="500" step="1" value={newPrice} onChange={(event) => setNewPrice(event.target.value)} placeholder="220000" required />
              </label>
              <label>
                Tenant name (optional)
                <input value={newTenantName} onChange={(event) => setNewTenantName(event.target.value)} />
              </label>
              <label>
                Tenant phone (optional)
                <input type="tel" value={newTenantPhone} onChange={(event) => setNewTenantPhone(event.target.value)} placeholder="+256 7XX XXX XXX" />
              </label>
              <div className="admin-card-actions admin-modal-actions">
                <button className="admin-outline-button" type="button" onClick={closeAddUnitModal} disabled={saving}>Cancel</button>
                <button className="admin-primary-button" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save unit'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <nav className="admin-mobile-nav" aria-label="Landlord navigation">
        {[
          ['overview', 'Overview'],
          ['payments', 'Payments'],
          ['units', 'Units'],
        ].map(([key, label]) => (
          <button key={key} className={view === key ? 'active' : ''} onClick={() => setView(key)}>{label}</button>
        ))}
      </nav>
    </div>
  );
}
