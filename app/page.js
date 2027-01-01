'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import AmbientPlayer from './ambient-player';
import { currentMonthLabel, MONTHS } from '../lib/months';
import { downloadReceiptPdf, playReceiptTearSound } from '../lib/receipt-effects';
import './tenant-payment.css';

export default function App() {
  // Units state
  const [units, setUnits] = useState([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState('');

  // Tenant Payment state
  const [selectedUnitId, setSelectedUnitId] = useState('1');
  const [selectedMonths, setSelectedMonths] = useState(() => [currentMonthLabel()]);
  const [monthToAdd, setMonthToAdd] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('MTN Mobile Money');
  const [paymentStep, setPaymentStep] = useState('form'); // form, processing, receipt
  const [receiptData, setReceiptData] = useState(null);
  const [paymentError, setPaymentError] = useState('');
  const [pendingPayment, setPendingPayment] = useState(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [pendingMessage, setPendingMessage] = useState('');
  const [receiptTearing, setReceiptTearing] = useState(false);
  const [receiptDownloadError, setReceiptDownloadError] = useState('');
  const [receiptSoundWarning, setReceiptSoundWarning] = useState('');

  const monthsList = MONTHS;

  // Load units (public list: no tenant details) from the database
  useEffect(() => {
    fetch('/api/units')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.units) throw new Error(d.message || 'Could not load units.');
        setUnits(d.units);
        setUnitsError('');
        setSelectedUnitId((prev) => (d.units.some((u) => u.id === prev) ? prev : d.units[0]?.id || ''));
      })
      .catch((err) => setUnitsError(err.message || 'Could not load units.'))
      .finally(() => setUnitsLoading(false));
  }, []);

  const currentUnit = units.find(u => u.id === selectedUnitId) || units[0] || { id: '', name: '', location: '', price: 0, tenant: 'N/A', occupied: false };
  const totalPrice = currentUnit.price * (selectedMonths.length || 1);
  const receiptMonths = Array.isArray(receiptData?.months)
    ? receiptData.months.join(', ')
    : String(receiptData?.months || '—');

  const handleReceiptDownload = () => {
    if (!receiptData || receiptTearing) return;
    setReceiptDownloadError('');
    setReceiptSoundWarning('');
    setReceiptTearing(true);
    void playReceiptTearSound().then((soundPlayed) => {
      if (!soundPlayed) setReceiptSoundWarning('Tear sound is unavailable in this browser; the receipt will still download.');
    });
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(async () => {
      try {
        await downloadReceiptPdf(receiptData);
      } catch {
        setReceiptDownloadError('Could not create the receipt PDF. Please try again.');
      } finally {
        setReceiptTearing(false);
      }
    }, reducedMotion ? 0 : 1650);
  };

  const handleMonthAdd = (month) => {
    if (month && !selectedMonths.includes(month)) {
      setSelectedMonths((current) => [...current, month].sort(
        (a, b) => monthsList.indexOf(a) - monthsList.indexOf(b)
      ));
    }
    setMonthToAdd('');
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!phoneNumber || !currentUnit.id || pendingPayment) return;
    setPaymentError('');
    setPendingMessage('');
    setPaymentStep('processing');

    try {
      // 1) Start the payment on the server. The server works out the amount from the unit's price.
      const startRes = await fetch('/api/pay-nylon-rent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unitId: currentUnit.id,
          months: selectedMonths,
          name: tenantName,
          email: tenantEmail,
          phone: phoneNumber,
          network: paymentProvider,
        }),
      });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.success) {
        throw new Error(startData.message || 'Could not start payment.');
      }

      setPendingPayment({
        reference: startData.reference,
        unitName: currentUnit.name,
        months: [...selectedMonths],
        amount: totalPrice,
        phone: phoneNumber,
        network: paymentProvider,
      });
    } catch (err) {
      setPaymentError(err.message || 'Could not start payment.');
      setPaymentStep('form');
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!pendingPayment || checkingPayment) return;
    setCheckingPayment(true);
    setPendingMessage('');
    try {
      const statusRes = await fetch(`/api/payment-status?reference=${encodeURIComponent(pendingPayment.reference)}`);
      const statusData = await statusRes.json();
      if (statusData.status === 'success') {
        setReceiptData(statusData.receipt);
        setPendingPayment(null);
        setPaymentStep('receipt');
      } else if (statusData.status === 'failed') {
        setPendingPayment(null);
        setPaymentError(statusData.message || 'The payment was declined or cancelled.');
        setPaymentStep('form');
      } else if (!statusRes.ok || statusData.status === 'error') {
        setPendingMessage(statusData.message || 'Could not confirm the payment status. Please try checking again before paying again.');
      } else {
        setPendingMessage('Still waiting for the mobile money confirmation. Check again in a moment; do not start another payment yet.');
      }
    } catch {
      setPendingMessage('Could not confirm the payment status. Check your connection and try again before paying again.');
    } finally {
      setCheckingPayment(false);
    }
  };

  return (
    <div className="tenant-app-shell">
      {paymentStep !== 'processing' && (
        <header className="tenant-site-header">
          <h1>Beverly Kiko Housing</h1>
          <Link href="/admin" className="tenant-admin-link">Landlord portal</Link>
        </header>
      )}

      <main className="tenant-main-shell">
          <div className={`tenant-payment-page${paymentStep === 'processing' ? ' tenant-waiting-page' : ''}`}>
            
            {pendingPayment && paymentStep === 'form' && (
              <div className="tenant-pending-notice" role="status">
                <strong>A payment is still awaiting confirmation.</strong>
                <span>Check its status before trying to pay again, so you are not charged twice.</span>
                <button type="button" onClick={() => setPaymentStep('processing')}>Return to pending payment</button>
              </div>
            )}

            {paymentStep === 'form' && (
              <>
                <h2 className="tenant-page-title">Pay your rent</h2>
                {unitsError && <div className="tenant-form-error">Could not load housing units. Please try again later or contact the landlord.</div>}
                {paymentError && <div className="tenant-form-error" role="alert">{paymentError}</div>}
                <form className="tenant-payment-layout" onSubmit={handlePaySubmit}>
                  <div className="tenant-payment-fields">
                    <section className="tenant-form-section">
                      <h3>1. Your unit</h3>
                      <label htmlFor="rent-unit">Housing unit</label>
                      <select
                        id="rent-unit"
                        value={selectedUnitId}
                        onChange={(event) => setSelectedUnitId(event.target.value)}
                        required
                      >
                        {unitsLoading && <option value="">Loading units...</option>}
                        {!unitsLoading && units.length === 0 && <option value="">{unitsError || 'No units available yet'}</option>}
                        {units.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name}, {unit.location} (UGX {Number(unit.price).toLocaleString()} a month)
                          </option>
                        ))}
                      </select>
                    </section>

                    <section className="tenant-form-section">
                      <h3>2. Months to pay</h3>
                      <div className="tenant-month-picker">
                        <label htmlFor="rent-months">Add month</label>
                        <select
                          id="rent-months"
                          value={monthToAdd}
                          onChange={(event) => handleMonthAdd(event.target.value)}
                        >
                          <option value="">Select a month</option>
                          {monthsList.map((month) => (
                            <option key={month} value={month} disabled={selectedMonths.includes(month)}>
                              {month}{selectedMonths.includes(month) ? ' (selected)' : ''}
                            </option>
                          ))}
                        </select>
                        <div className="tenant-selected-months" aria-live="polite">
                          {selectedMonths.map((month) => (
                            <div className="tenant-selected-month" key={month}>
                              <span>{month}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${month}`}
                                disabled={selectedMonths.length === 1}
                                onClick={() => setSelectedMonths((current) => current.filter((value) => value !== month))}
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                        <p className="tenant-month-hint">Add one or more months. Each month is charged at the unit’s monthly rent.</p>
                      </div>
                    </section>

                    <section className="tenant-form-section">
                      <h3>3. Your details</h3>
                      <label htmlFor="tenant-name">Full name</label>
                      <input
                        id="tenant-name"
                        type="text"
                        placeholder="e.g. Abram Carter"
                        value={tenantName}
                        onChange={(event) => setTenantName(event.target.value)}
                        required
                      />
                      <label htmlFor="tenant-phone">Mobile money number</label>
                      <input
                        id="tenant-phone"
                        type="tel"
                        placeholder="0770 000 000"
                        value={phoneNumber}
                        onChange={(event) => setPhoneNumber(event.target.value)}
                        required
                      />
                      <fieldset className="tenant-network-options">
                        <legend>Network</legend>
                        <label>
                          <input
                            type="radio"
                            name="payment-network"
                            value="MTN Mobile Money"
                            checked={paymentProvider === 'MTN Mobile Money'}
                            onChange={(event) => setPaymentProvider(event.target.value)}
                          />
                          MTN MoMo
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="payment-network"
                            value="Airtel Money"
                            checked={paymentProvider === 'Airtel Money'}
                            onChange={(event) => setPaymentProvider(event.target.value)}
                          />
                          Airtel Money
                        </label>
                      </fieldset>
                      <label htmlFor="tenant-email">Email for receipt (optional)</label>
                      <input
                        id="tenant-email"
                        type="email"
                        placeholder="name@example.com"
                        value={tenantEmail}
                        onChange={(event) => setTenantEmail(event.target.value)}
                      />
                    </section>
                  </div>

                  <aside className="tenant-payment-summary">
                    <h3>Summary</h3>
                    <p>{currentUnit.name}, {selectedMonths.length} {selectedMonths.length === 1 ? 'month' : 'months'} selected</p>
                    <p className="tenant-summary-months">{selectedMonths.join(', ')}</p>
                    <strong>UGX {totalPrice.toLocaleString()}</strong>
                    <button type="submit" disabled={Boolean(pendingPayment) || unitsLoading || units.length === 0}>
                      {pendingPayment ? 'Payment awaiting confirmation' : `Pay UGX ${totalPrice.toLocaleString()}`}
                    </button>
                    <p>You will get a prompt on your phone. Enter your PIN there only.</p>
                  </aside>
                </form>
              </>
            )}

            {paymentStep === 'processing' && (
              pendingPayment ? (
                <section className="tenant-payment-waiting" aria-live="polite">
                  <span className="tenant-pending-badge">Pending</span>
                  <h2>Check your phone</h2>
                  <p>
                    Approve the {pendingPayment.network} prompt by entering your PIN.
                    Your rent is not paid until {pendingPayment.network} confirms it.
                  </p>
                  <div className="tenant-pending-summary">
                    <strong>UGX {pendingPayment.amount.toLocaleString()}</strong>
                    <span>{pendingPayment.unitName}, {pendingPayment.months.join(', ')}</span>
                    <span>Reference TXN-{pendingPayment.reference.slice(0, 8).toUpperCase()}</span>
                  </div>
                  <p className="tenant-pending-hint">
                    No prompt? Wait a moment and check the status before paying again, so you are not charged twice.
                  </p>
                  {pendingMessage && <p className="tenant-pending-message" role="status">{pendingMessage}</p>}
                  <div className="tenant-waiting-actions">
                    <button type="button" onClick={handleCheckPaymentStatus} disabled={checkingPayment}>
                      {checkingPayment ? 'Checking…' : 'Check status'}
                    </button>
                    <button type="button" className="tenant-secondary-button" onClick={() => setPaymentStep('form')}>
                      Back to payment
                    </button>
                  </div>
                </section>
              ) : (
                <div className="tenant-payment-waiting tenant-payment-starting" role="status">
                  <span className="tenant-pending-badge">Starting payment</span>
                  <h2>Sending mobile money prompt</h2>
                  <p>Please wait. We are creating your transaction before asking you to approve it on your phone.</p>
                </div>
              )
            )}

            {paymentStep === 'receipt' && receiptData && (
              <section className="tenant-receipt-page">
                <article className={`tenant-receipt-card${receiptTearing ? ' is-tearing' : ''}`} aria-label="Payment receipt">
                  <div className="tenant-receipt-stub">
                    <span className="tenant-receipt-success-icon" aria-hidden="true">✓</span>
                    <div className="tenant-receipt-perforation" aria-hidden="true" />
                  </div>
                  <div className="tenant-receipt-body">
                    <div className="tenant-receipt-top">
                      <h2>Payment Success!</h2>
                      <p>Your payment has been successfully confirmed.</p>
                      <span className="tenant-receipt-total-label">Total payment</span>
                      <strong className="tenant-receipt-total">UGX {Number(receiptData.total).toLocaleString('en-UG')}</strong>
                    </div>
                    <div className="tenant-receipt-bottom">
                      <div className="tenant-receipt-details">
                        <div className="tenant-receipt-detail">
                          <span>Reference</span><strong>{receiptData.txId}</strong>
                        </div>
                        <div className="tenant-receipt-detail">
                          <span>Payment time</span><strong>{receiptData.date}</strong>
                        </div>
                        <div className="tenant-receipt-detail">
                          <span>Payment method</span><strong>{receiptData.network}</strong>
                        </div>
                        <div className="tenant-receipt-detail">
                          <span>Tenant name</span><strong>{receiptData.tenantName}</strong>
                        </div>
                        <div className="tenant-receipt-detail">
                          <span>Housing unit</span><strong>{receiptData.unitName}</strong>
                        </div>
                        <div className="tenant-receipt-detail">
                          <span>Months covered</span><strong>{receiptMonths}</strong>
                        </div>
                        <div className="tenant-receipt-detail tenant-receipt-detail-phone">
                          <span>Mobile money number</span><strong>{receiptData.phone}</strong>
                        </div>
                      </div>
                      <div className="tenant-receipt-brand">Beverly Kiko Housing Uganda</div>
                    </div>
                  </div>
                </article>

                <div className="tenant-receipt-actions">
                  <button type="button" className="tenant-receipt-download" onClick={handleReceiptDownload} disabled={receiptTearing}>
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                      <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 13.5v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {receiptTearing ? 'Tearing receipt…' : 'Tear receipt & download PDF'}
                  </button>
                  <button
                    type="button"
                    className="tenant-receipt-new-payment"
                    onClick={() => {
                      setSelectedMonths([currentMonthLabel()]);
                      setPaymentError('');
                      setReceiptDownloadError('');
                      setPaymentStep('form');
                    }}
                    disabled={receiptTearing}
                  >
                    New payment
                  </button>
                </div>
                {receiptDownloadError && <p className="tenant-receipt-download-error" role="alert">{receiptDownloadError}</p>}
                {receiptSoundWarning && <p className="tenant-receipt-sound-warning" role="status">{receiptSoundWarning}</p>}
              </section>
            )}

          </div>

      </main>

      <AmbientPlayer />
    </div>
  );
}