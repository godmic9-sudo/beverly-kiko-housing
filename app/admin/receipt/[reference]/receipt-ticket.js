'use client';

import React, { useState } from 'react';
import { downloadReceiptPdf, playReceiptTearSound } from '../../../../lib/receipt-effects';

export default function ReceiptTicket({ receipt }) {
  const [isTearing, setIsTearing] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [soundWarning, setSoundWarning] = useState('');

  const handleDownload = () => {
    if (isTearing) return;
    setDownloadError('');
    setSoundWarning('');
    setIsTearing(true);
    void playReceiptTearSound().then((soundPlayed) => {
      if (!soundPlayed) setSoundWarning('Tear sound is unavailable in this browser; the PDF will still download.');
    });

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(async () => {
      try {
        await downloadReceiptPdf(receipt);
      } catch {
        setDownloadError('Could not create the receipt PDF. Please try again.');
      } finally {
        setIsTearing(false);
      }
    }, reducedMotion ? 0 : 1650);
  };

  return (
    <>
      <article className={`admin-receipt-ticket${isTearing ? ' is-tearing' : ''}`} aria-label="Payment receipt">
        <div className="admin-receipt-stub">
          <span className="admin-receipt-success-icon" aria-hidden="true">✓</span>
          <div className="admin-receipt-perforation" aria-hidden="true" />
        </div>
        <div className="admin-receipt-body">
          <header className="admin-receipt-header">
            <h1>Payment Success!</h1>
            <p className="admin-receipt-subtitle">Your payment has been successfully processed.</p>
            <span className="admin-receipt-total-label">Total payment</span>
            <strong className="admin-receipt-total">UGX {Number(receipt.total).toLocaleString('en-UG')}</strong>
          </header>

          <dl className="admin-receipt-details">
            <div><dt>Reference</dt><dd>{receipt.txId}</dd></div>
            <div><dt>Payment time</dt><dd>{receipt.date}</dd></div>
            <div><dt>Payment method</dt><dd>{receipt.network}</dd></div>
            <div><dt>Tenant name</dt><dd>{receipt.tenantName}</dd></div>
            <div><dt>Housing unit</dt><dd>{receipt.unitName}</dd></div>
            <div><dt>Months covered</dt><dd>{receipt.months}</dd></div>
            <div className="admin-receipt-phone"><dt>Mobile money number</dt><dd>{receipt.phone}</dd></div>
            {receipt.email && <div className="admin-receipt-phone"><dt>Receipt email</dt><dd>{receipt.email}</dd></div>}
          </dl>

          <footer className="admin-receipt-footer">
            <button type="button" className="admin-receipt-download" onClick={handleDownload} disabled={isTearing}>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <path d="M10 2.5v9m0 0 3.5-3.5M10 11.5 6.5 8M3.5 13.5v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {isTearing ? 'Tearing receipt…' : 'Get PDF Receipt'}
            </button>
            <span className="admin-receipt-verified">PAID &amp; VERIFIED · {receipt.txId}</span>
          </footer>
        </div>
        <div className="admin-receipt-grooves" aria-hidden="true" />
      </article>
      {downloadError && <p className="admin-receipt-download-error" role="alert">{downloadError}</p>}
      {soundWarning && <p className="admin-receipt-sound-warning" role="status">{soundWarning}</p>}
    </>
  );
}
