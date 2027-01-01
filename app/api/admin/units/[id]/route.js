import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../auth';
import { query } from '../../../../../lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req, { params }) {
  if (!(await requireAdmin())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ message: 'Invalid body' }, { status: 400 }); }

  const price = body?.price === undefined ? null : Number(body.price);
  const hasTenant = Object.prototype.hasOwnProperty.call(body || {}, 'tenant');
  const tenant = hasTenant
    ? String(body.tenant || '').trim().slice(0, 160) || 'N/A'
    : null;

  if (price !== null && (!Number.isInteger(price) || price < 500)) {
    return NextResponse.json({ message: 'Monthly rent must be a whole number of at least UGX 500.' }, { status: 400 });
  }
  if (price === null && !hasTenant) {
    return NextResponse.json({ message: 'Provide a price or tenant to update.' }, { status: 400 });
  }

  const { rows } = await query(
    `UPDATE units
        SET price = COALESCE($2, price),
            tenant = COALESCE($3, tenant),
            occupied = CASE WHEN $3 IS NULL THEN occupied ELSE $3 <> 'N/A' END
      WHERE id = $1
      RETURNING id, name, location, price, tenant, occupied`,
    [params.id, price, tenant]
  );
  if (!rows[0]) return NextResponse.json({ message: 'Housing unit not found.' }, { status: 404 });

  return NextResponse.json({ unit: rows[0] });
}

export async function DELETE(_req, { params }) {
  if (!(await requireAdmin())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  await query('DELETE FROM units WHERE id = $1', [params.id]);
  return NextResponse.json({ ok: true });
}
