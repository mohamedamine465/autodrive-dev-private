const PDFDocument = require('pdfkit');
const { formatDateOnly } = require('./dateUtils');

const STATUS_LABELS = {
  EN_ATTENTE: 'En attente de validation',
  CONFIRMEE: 'Confirmée',
  EN_COURS: 'En cours de location',
  TERMINEE: 'Terminée',
  REFUSEE: 'Refusée',
  ANNULEE: 'Annulée',
};

const PAYMENT_LABELS = {
  NON_PAYE: 'Non payé',
  PARTIELLEMENT_PAYE: 'Partiellement payé',
  PAYE: 'Payé intégralement',
};

const CATEGORY_LABELS = {
  CITADINE: 'Citadine',
  BERLINE: 'Berline',
  SUV: 'SUV',
  UTILITAIRE: 'Utilitaire',
  LUXE: 'Luxe',
};

function formatMAD(value) {
  const num = Number(value || 0);
  const parts = num.toFixed(2).split('.');
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const decPart = parts[1] === '00' ? '' : `.${parts[1]}`;
  return `${intPart}${decPart} MAD`;
}

function formatKm(value) {
  const num = Number(value || 0);
  return `${String(Math.round(num)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} km`;
}

function buildReservationPdfBuffer(reservation) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    // 1. En-tête AutoDrive
    doc
      .rect(leftX, 44, pageWidth, 64)
      .fill('#1e3a8a');

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('AUTODRIVE', leftX + 18, 57);

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#dbeafe')
      .text('Agence de Location de Voitures — Contrat & Facture Récapitulative', leftX + 18, 82);

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#ffffff')
      .text(`Réf : ${reservation.reference}`, leftX, 60, {
        width: pageWidth - 18,
        align: 'right',
      });

    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#dbeafe')
      .text(
        `Édité le : ${formatDateOnly(new Date())}`,
        leftX,
        82,
        { width: pageWidth - 18, align: 'right' }
      );

    let y = 124;

    // Bandeau statut dossier
    doc
      .rect(leftX, y, pageWidth, 28)
      .fillAndStroke('#eff6ff', '#bfdbfe');

    doc
      .fillColor('#1e3a8a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(
        `Statut du contrat : ${STATUS_LABELS[reservation.status] || reservation.status}`,
        leftX + 12,
        y + 9
      );

    y += 42;

    // 2. Bloc Client & Véhicule côte à côte
    const colWidth = (pageWidth - 16) / 2;
    const rightColX = leftX + colWidth + 16;

    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('INFORMATIONS CLIENT', leftX, y);

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('VÉHICULE LOUÉ', rightColX, y);

    y += 16;
    doc
      .moveTo(leftX, y)
      .lineTo(leftX + colWidth, y)
      .strokeColor('#cbd5e1')
      .stroke();
    doc
      .moveTo(rightColX, y)
      .lineTo(rightColX + colWidth, y)
      .strokeColor('#cbd5e1')
      .stroke();

    y += 8;

    const client = reservation.user || {};
    const vehicle = reservation.vehicle || {};

    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(`Nom : ${client.firstName || ''} ${client.lastName || ''}`.trim(), leftX, y, {
      width: colWidth,
    });
    doc.text(`Email : ${client.email || '—'}`, leftX, y + 15, { width: colWidth });
    doc.text(`Téléphone : ${client.phone || 'Non renseigné'}`, leftX, y + 30, { width: colWidth });
    doc.text(
      `N° Permis : ${client.driverLicenseNumber || 'À présenter au comptoir'}`,
      leftX,
      y + 45,
      { width: colWidth }
    );

    doc.text(
      `Modèle : ${vehicle.brand || ''} ${vehicle.model || ''} (${vehicle.year || ''})`.trim(),
      rightColX,
      y,
      { width: colWidth }
    );
    doc.text(`Immatriculation : ${vehicle.plateNumber || '—'}`, rightColX, y + 15, {
      width: colWidth,
    });
    doc.text(
      `Catégorie : ${CATEGORY_LABELS[vehicle.category] || vehicle.category || '—'}`,
      rightColX,
      y + 30,
      { width: colWidth }
    );
    doc.text(
      `Motorisation : ${vehicle.fuelType || '—'} / ${vehicle.transmission || '—'}`,
      rightColX,
      y + 45,
      { width: colWidth }
    );

    y += 74;

    // 3. Période de location
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('PÉRIODE DE LOCATION', leftX, y);

    y += 16;
    doc.moveTo(leftX, y).lineTo(leftX + pageWidth, y).strokeColor('#cbd5e1').stroke();
    y += 8;

    const startStr = formatDateOnly(reservation.startDate);
    const endStr = formatDateOnly(reservation.endDate);
    const actualReturnStr = formatDateOnly(reservation.actualReturnDate);

    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(
      `Départ prévu : ${startStr}    |    Retour prévu : ${endStr}    |    Durée initiale : ${reservation.daysCount} jour(s)`,
      leftX,
      y
    );
    y += 15;
    if (actualReturnStr) {
      doc.text(
        `Date réelle de restitution : ${actualReturnStr}${
          reservation.lateDays > 0 ? ` (${reservation.lateDays} jour(s) de retard)` : ' (restitué dans les délais)'
        }`,
        leftX,
        y
      );
      y += 15;
    }

    y += 12;

    // 4. Détail de la tarification
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('DÉTAIL DE LA TARIFICATION (DEVISE : MAD)', leftX, y);

    y += 16;
    doc.rect(leftX, y, pageWidth, 22).fill('#f1f5f9');
    doc.fillColor('#334155').font('Helvetica-Bold').fontSize(9);
    doc.text('Désignation', leftX + 10, y + 6);
    doc.text('Détail calcul', leftX + 250, y + 6);
    doc.text('Montant', leftX, y + 6, { width: pageWidth - 10, align: 'right' });

    y += 26;

    const dailyPrice = Number(reservation.dailyPriceSnapshot);
    const vehicleSubtotal = Number((dailyPrice * reservation.daysCount).toFixed(2));

    const drawRow = (label, calc, amountStr, bold = false) => {
      doc
        .fillColor('#0f172a')
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(9.5);
      doc.text(label, leftX + 10, y, { width: 235 });
      doc.text(calc, leftX + 250, y, { width: 145 });
      doc.text(amountStr, leftX, y, { width: pageWidth - 10, align: 'right' });
      y += 19;
      doc.moveTo(leftX, y - 3).lineTo(leftX + pageWidth, y - 3).strokeColor('#e2e8f0').stroke();
    };

    drawRow(
      `Location véhicule (${vehicle.brand || ''} ${vehicle.model || ''})`,
      `${formatMAD(dailyPrice)} x ${reservation.daysCount} j`,
      formatMAD(vehicleSubtotal)
    );

    const optionsList = Array.isArray(reservation.options) ? reservation.options : [];
    if (optionsList.length > 0) {
      for (const ro of optionsList) {
        const optName = ro.option?.name || ro.name || `Option #${ro.optionId}`;
        const unit = Number(ro.unitPriceSnapshot);
        const calcLabel =
          ro.pricingTypeSnapshot === 'PER_DAY'
            ? `${formatMAD(unit)} x ${reservation.daysCount} j`
            : 'Forfait unique';
        drawRow(`Option : ${optName}`, calcLabel, formatMAD(ro.subtotal));
      }
    } else {
      drawRow('Options complémentaires', 'Aucune option souscrite', formatMAD(0));
    }

    const penaltyAmount = Number(reservation.penaltyAmount || 0);
    if (reservation.lateDays > 0 || penaltyAmount > 0) {
      drawRow(
        'Pénalités de retard (RG-05 : +20% / jour)',
        `${reservation.lateDays} j x ${formatMAD(dailyPrice * 1.2)}`,
        formatMAD(penaltyAmount)
      );
    }

    y += 4;
    doc.rect(leftX, y, pageWidth, 26).fill('#eff6ff');
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(11);
    doc.text('MONTANT TOTAL TTC', leftX + 10, y + 7);
    doc.text(formatMAD(reservation.totalPrice), leftX, y + 7, {
      width: pageWidth - 10,
      align: 'right',
    });

    y += 38;

    // 5. Règlement sur place
    const total = Number(reservation.totalPrice || 0);
    const paid = Number(reservation.amountPaid || 0);
    const remaining = Math.max(0, Number((total - paid).toFixed(2)));

    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('RÈGLEMENT EN AGENCE', leftX, y);

    y += 16;
    doc.moveTo(leftX, y).lineTo(leftX + pageWidth, y).strokeColor('#cbd5e1').stroke();
    y += 8;

    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(
      `Statut du paiement : ${PAYMENT_LABELS[reservation.paymentStatus] || reservation.paymentStatus}`,
      leftX,
      y
    );
    doc.text(
      `Montant encaissé : ${formatMAD(paid)}    |    Reste dû : ${formatMAD(remaining)}`,
      leftX,
      y + 15
    );

    y += 38;

    // 6. Relevés kilométriques & État des lieux (si présents)
    const hasCheckOut =
      reservation.startMileage !== null && reservation.startMileage !== undefined;
    const hasCheckIn =
      reservation.endMileage !== null && reservation.endMileage !== undefined;

    if (hasCheckOut || hasCheckIn || reservation.checkOutNotes || reservation.checkInNotes) {
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('SUIVI OPÉRATIONNEL (DÉPART / RETOUR)', leftX, y);

      y += 16;
      doc.moveTo(leftX, y).lineTo(leftX + pageWidth, y).strokeColor('#cbd5e1').stroke();
      y += 8;

      doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
      if (hasCheckOut) {
        doc.text(
          `Départ (Check-out) — Kilométrage : ${formatKm(reservation.startMileage)}${
            reservation.checkOutNotes ? ` | Notes : ${reservation.checkOutNotes}` : ''
          }`,
          leftX,
          y,
          { width: pageWidth }
        );
        y += doc.heightOfString(
          `Départ (Check-out) — Kilométrage : ${formatKm(reservation.startMileage)}${
            reservation.checkOutNotes ? ` | Notes : ${reservation.checkOutNotes}` : ''
          }`,
          { width: pageWidth }
        ) + 6;
      }

      if (hasCheckIn) {
        doc.text(
          `Retour (Check-in) — Kilométrage : ${formatKm(reservation.endMileage)}${
            reservation.checkInNotes ? ` | Notes : ${reservation.checkInNotes}` : ''
          }`,
          leftX,
          y,
          { width: pageWidth }
        );
      }
    }

    // Pied de page
    const footerY = doc.page.height - 52;
    doc
      .moveTo(leftX, footerY - 8)
      .lineTo(leftX + pageWidth, footerY - 8)
      .strokeColor('#e2e8f0')
      .stroke();

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748b')
      .text(
        'AutoDrive — Agence de location automobile • Paiement exclusivement sur place en Dirham Marocain (MAD).',
        leftX,
        footerY,
        { width: pageWidth, align: 'center' }
      );

    doc.end();
  });
}

module.exports = {
  buildReservationPdfBuffer,
};
