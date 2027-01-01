let receiptTearAudio;

export async function playReceiptTearSound() {
  try {
    if (!receiptTearAudio) {
      // Real paper-tear recording, Freesound 489969 (CC0).
      receiptTearAudio = new Audio('/audio/receipt-paper-tear.mp3');
      receiptTearAudio.preload = 'auto';
      receiptTearAudio.volume = 0.55;
    }

    const audio = receiptTearAudio;
    audio.pause();
    audio.currentTime = 0;
    await audio.play();
    window.setTimeout(() => {
      audio.pause();
      audio.currentTime = 0;
    }, 1650);
    return true;
  } catch {
    return false;
  }
}

export async function downloadReceiptPdf(receipt) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const cardX = 12;
  const cardY = 12;
  const cardWidth = pageWidth - cardX * 2;
  const monthLabel = Array.isArray(receipt.months) ? receipt.months.join(', ') : String(receipt.months || '—');
  const amount = Number(receipt.total || 0).toLocaleString('en-UG');

  doc.setFillColor(243, 246, 245);
  doc.rect(0, 0, pageWidth, doc.internal.pageSize.getHeight(), 'F');
  doc.setFillColor(36, 38, 43);
  doc.roundedRect(cardX, cardY, cardWidth, 186, 7, 7, 'F');

  doc.setFillColor(48, 205, 145);
  doc.circle(pageWidth / 2, 29, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(20, 45, 37);
  doc.text('OK', pageWidth / 2, 30.5, { align: 'center' });

  doc.setFillColor(241, 243, 245);
  for (let x = cardX + 7; x < pageWidth - cardX - 7; x += 2.3) {
    doc.circle(x, 39, 0.55, 'F');
  }

  doc.setTextColor(250, 251, 252);
  doc.setFontSize(17);
  doc.text('Payment Success!', pageWidth / 2, 53, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(184, 188, 195);
  doc.text('Your rent payment has been confirmed.', pageWidth / 2, 61, { align: 'center' });

  doc.setDrawColor(73, 76, 83);
  doc.line(cardX + 9, 70, pageWidth - cardX - 9, 70);
  doc.setFontSize(8);
  doc.setTextColor(174, 178, 185);
  doc.text('TOTAL PAYMENT', pageWidth / 2, 81, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(250, 251, 252);
  doc.text(`UGX ${amount}`, pageWidth / 2, 92, { align: 'center' });

  const details = [
    ['Reference', receipt.txId || '—'],
    ['Payment time', receipt.date || '—'],
    ['Payment method', `${receipt.network || 'Mobile Money'} ${receipt.phone || ''}`.trim()],
    ['Tenant name', receipt.tenantName || '—'],
    ['Housing unit', receipt.unitName || '—'],
    ['Months covered', monthLabel],
  ];
  const detailWidth = 52;
  const detailHeight = 23;
  const detailGap = 4;
  const left = cardX + 8;
  const top = 102;

  details.forEach(([label, value], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = left + column * (detailWidth + detailGap);
    const y = top + row * (detailHeight + 4);
    doc.setDrawColor(73, 76, 83);
    doc.roundedRect(x, y, detailWidth, detailHeight, 2, 2, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(174, 178, 185);
    doc.text(label, x + 3, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(250, 251, 252);
    doc.text(doc.splitTextToSize(String(value), detailWidth - 6).slice(0, 2), x + 3, y + 13);
  });

  doc.setDrawColor(73, 76, 83);
  doc.line(cardX + 9, 181, pageWidth - cardX - 9, 181);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(48, 205, 145);
  doc.text('PAID & VERIFIED', pageWidth / 2, 189, { align: 'center' });

  doc.setFillColor(243, 246, 245);
  for (let x = cardX + 3; x < pageWidth - cardX - 2; x += 5.5) {
    doc.circle(x, cardY + 186, 2.6, 'F');
  }

  const safeReference = String(receipt.txId || 'payment').replace(/[^a-z0-9-]/gi, '-');
  doc.save(`${safeReference.toLowerCase()}-rent-receipt.pdf`);
}
