'use client';

export default function PrintReceiptButton() {
  return (
    <button className="admin-receipt-print-button" type="button" onClick={() => window.print()}>
      Print receipt
    </button>
  );
}
