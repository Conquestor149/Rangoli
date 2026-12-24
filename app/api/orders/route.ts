import { NextRequest, NextResponse } from 'next/server';
import { adminDb, supabase } from '@/lib/supabase';
import { Resend } from 'resend';

export const dynamic = 'force-dynamic';

type OrderItemInput = { product_id: string; quantity: number };
type CustomerInput = {
  name?: string;
  mobile?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  notes?: string;
};

export async function POST(req: NextRequest) {
  let customerId: string | undefined;
  let orderId: string | undefined;

  try {
    const body = await req.json();
    const c = body?.customer as CustomerInput | undefined;
    const items = body?.items as OrderItemInput[] | undefined;

    if (!c?.name?.trim()) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 });
    }
    if (!/^\+?[0-9\s-]{10,15}$/.test(c.mobile?.trim() || '')) {
      return NextResponse.json({ error: 'Please enter a valid mobile number (10 to 15 digits).' }, { status: 400 });
    }
    if (!c.address?.trim()) {
      return NextResponse.json({ error: 'Please enter your delivery address.' }, { status: 400 });
    }
    if (!c.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (!['UPI / Bank Transfer', 'Cash / mutually agreed method'].includes(String(body.payment_method || ''))) {
      return NextResponse.json({ error: 'Please select a payment method.' }, { status: 400 });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Your cart is empty. Please add a product before placing an order.' }, { status: 400 });
    }

    const quantities = items.map((item) => Number(item.quantity));
    if (items.some((item, i) => !item?.product_id || !Number.isInteger(quantities[i]) || quantities[i] < 1 || quantities[i] > 100)) {
      return NextResponse.json({ error: 'One or more product quantities are invalid. Please review your cart.' }, { status: 400 });
    }

    const db = adminDb();
    const ids = [...new Set(items.map((item) => String(item.product_id)))];
    const { data: dbProducts, error: productError } = await supabase
      .from('products')
      .select('product_id, product_name, size, regular_price, special_quantity, special_price, availability')
      .in('product_id', ids);

    if (productError) {
      console.error('Order product lookup failed:', productError);
      throw new Error(`We could not verify the products in your cart: ${productError.message}`);
    }
    if (!dbProducts || dbProducts.length !== ids.length) {
      return NextResponse.json({ error: 'One or more selected products could not be found. Please refresh the shop and try again.' }, { status: 400 });
    }

    const orderItems = items.map((item) => {
      const p = dbProducts.find((product) => product.product_id === item.product_id);
      const q = Number(item.quantity);
      if (!p || !p.availability) {
        throw new Error('A selected product is currently unavailable. Please refresh the shop and try again.');
      }
      const unit = p.special_quantity && p.special_price && q >= p.special_quantity
        ? Number(p.special_price)
        : Number(p.regular_price);
      return {
        product_id: p.product_id,
        product_name_snapshot: p.product_name,
        product_size_snapshot: p.size,
        quantity: q,
        unit_price: unit,
        item_total: q * unit,
      };
    });

    const subtotal = orderItems.reduce((sum, item) => sum + item.item_total, 0);
    const discount = subtotal > 5000 ? subtotal * 0.10 : subtotal > 2000 ? subtotal * 0.05 : 0;
    const finalAmount = subtotal - discount;
    const orderNumber = `RM-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const { data: customer, error: customerError } = await db
      .from('customers')
      .insert({
        customer_name: c.name.trim(),
        mobile: c.mobile!.trim(),
        email: c.email.trim(),
        address: c.address.trim(),
        city: c.city?.trim() || null,
        state: c.state?.trim() || null,
        pincode: c.pincode?.trim() || null,
      })
      .select('customer_id')
      .single();

    if (customerError || !customer) {
      console.error('Order customer insert failed:', customerError);
      throw new Error(`Customer save failed: ${customerError?.message || 'Unknown database error'}${customerError?.code ? ` (code ${customerError.code})` : ''}`);
    }
    customerId = customer.customer_id;

    const { data: order, error: orderError } = await db
      .from('orders')
      .insert({
        order_number: orderNumber,
        customer_id: customerId,
        subtotal,
        discount,
        final_amount: finalAmount,
        payment_method: body.payment_method,
        payment_status: 'Pending',
        order_status: 'New Order',
        customer_notes: c.notes?.trim() || '',
      })
      .select('order_id')
      .single();

    if (orderError || !order) {
      console.error('Order header insert failed:', orderError);
      throw new Error(`Order save failed: ${orderError?.message || 'Unknown database error'}${orderError?.code ? ` (code ${orderError.code})` : ''}`);
    }
    orderId = order.order_id;

    const { error: itemsError } = await db
      .from('order_items')
      .insert(orderItems.map((item) => ({ ...item, order_id: orderId })));

    if (itemsError) {
      console.error('Order items insert failed:', itemsError);
      throw new Error(`Order items save failed: ${itemsError.message}${itemsError.code ? ` (code ${itemsError.code})` : ''}`);
    }

    // Email is a notification only. A mail-provider failure must never turn a
    // successfully saved order into a failed checkout response.
    if (process.env.RESEND_API_KEY && process.env.ORDER_NOTIFICATION_EMAIL) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const from = process.env.ORDER_FROM_EMAIL || 'Rangoli Mats <onboarding@resend.dev>';
      const money = (amount: number) =>
        new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);
      const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (ch) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
      const address = [c.address, c.city, c.state, c.pincode].filter(Boolean).join(', ');
      const detail = orderItems.map((item) =>
        `${item.product_id} | ${item.product_name_snapshot} | Qty ${item.quantity} | ${money(item.item_total)}`
      ).join('\n');
      const itemRows = orderItems.map((item) =>
        '<tr><td style="padding:12px 8px;border-bottom:1px solid #eee;"><b>' +
        esc(item.product_name_snapshot) + '</b><div style="font-size:12px;color:#777;">' +
        esc(item.product_id) + (item.product_size_snapshot ? ' · ' + esc(item.product_size_snapshot) : '') +
        '</div></td><td style="padding:12px 8px;text-align:center;border-bottom:1px solid #eee;">' +
        item.quantity + '</td><td style="padding:12px 8px;text-align:right;border-bottom:1px solid #eee;">' +
        money(item.item_total) + '</td></tr>'
      ).join('');
      const htmlEmail = (heading: string, intro: string, customerCopy: boolean) => `
        <div style="margin:0;padding:24px 10px;background:#f6f3ee;font-family:Arial,Helvetica,sans-serif;color:#302820;">
          <div style="max-width:640px;margin:auto;background:#fff;border:1px solid #eee;border-radius:12px;overflow:hidden;">
            <div style="padding:24px 28px;background:#7b3f18;color:#fff;">
              <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;">Rangoli Mats</div>
              <h1 style="font-size:24px;margin:8px 0 0;">${heading}</h1>
            </div>
            <div style="padding:26px 28px;">
              <p style="line-height:1.6;">${intro}</p>
              <div style="padding:14px 16px;background:#faf6f1;border-radius:8px;margin:18px 0;">
                <div style="font-size:11px;color:#777;text-transform:uppercase;">Order number</div>
                <strong style="font-size:18px;">${esc(orderNumber)}</strong>
              </div>
              <h2 style="font-size:16px;margin:24px 0 8px;">Customer details</h2>
              <table role="presentation" style="width:100%;font-size:14px;border-collapse:collapse;">
                <tr><td style="padding:6px 0;color:#777;width:120px;">Name</td><td>${esc(c.name)}</td></tr>
                <tr><td style="padding:6px 0;color:#777;">Phone</td><td>${esc(c.mobile)}</td></tr>
                <tr><td style="padding:6px 0;color:#777;">Email</td><td>${esc(c.email)}</td></tr>
                <tr><td style="padding:6px 0;color:#777;vertical-align:top;">Address</td><td>${esc(address)}</td></tr>
                <tr><td style="padding:6px 0;color:#777;">Payment</td><td>${esc(body.payment_method)}</td></tr>
              </table>
              <h2 style="font-size:16px;margin:24px 0 8px;">Special instructions</h2>
              <div style="padding:12px 14px;background:#fffaf3;border:1px solid #f0e4d5;border-radius:8px;font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(c.notes?.trim() || 'No special instructions provided.')}</div>
              <h2 style="font-size:16px;margin:24px 0 8px;">Items ordered</h2>
              <table role="presentation" style="width:100%;font-size:14px;border-collapse:collapse;">
                <thead><tr style="background:#faf6f1;"><th style="padding:10px;text-align:left;">Product</th><th style="padding:10px;">Qty</th><th style="padding:10px;text-align:right;">Amount</th></tr></thead>
                <tbody>${itemRows}</tbody>
              </table>
              <table role="presentation" style="width:100%;margin-top:14px;border-collapse:collapse;font-size:14px;">
                <tr><td style="padding:7px 0;color:#777;">Subtotal</td><td style="text-align:right;">${money(subtotal)}</td></tr>
                <tr><td style="padding:7px 0;color:#777;">Discount</td><td style="text-align:right;">− ${money(discount)}</td></tr>
                <tr><td style="padding:13px 0;border-top:1px solid #ddd;font-weight:bold;font-size:17px;">Order total</td><td style="padding:13px 0;border-top:1px solid #ddd;text-align:right;font-weight:bold;font-size:17px;color:#7b3f18;">${money(finalAmount)}</td></tr>
              </table>
              <p style="margin-top:24px;line-height:1.6;">${customerCopy ? 'We will contact you to confirm your order and offline payment details.' : 'Please contact the customer to confirm the order and payment.'}</p>
            </div>
            <div style="padding:16px 28px;background:#faf6f1;color:#777;font-size:12px;">Thank you for choosing Rangoli Mats.</div>
          </div>
        </div>`;
      const ownerText = `NEW ORDER RECEIVED\nOrder number: ${orderNumber}\n\nCUSTOMER DETAILS\nName: ${c.name}\nPhone: ${c.mobile}\nEmail: ${c.email}\nAddress: ${address}\nPayment: ${body.payment_method}\nSpecial instructions: ${c.notes?.trim() || 'None'}\n\nITEMS ORDERED\n${detail}\n\nSubtotal: ${money(subtotal)}\nDiscount: ${money(discount)}\nOrder total: ${money(finalAmount)}`;
      const customerText = `Hello ${c.name},\n\nThank you for your order. We have received it successfully.\n\nORDER NUMBER: ${orderNumber}\n\nCUSTOMER DETAILS\nName: ${c.name}\nPhone: ${c.mobile}\nEmail: ${c.email}\nDelivery address: ${address}\nPayment method: ${body.payment_method}\nSpecial instructions: ${c.notes?.trim() || 'None'}\n\nITEMS ORDERED\n${detail}\n\nSubtotal: ${money(subtotal)}\nDiscount: ${money(discount)}\nOrder total: ${money(finalAmount)}\n\nWe will contact you to confirm your order and offline payment details.\n\nThank you,\nRangoli Mats`;

      try {
        const ownerResult = await resend.emails.send({
          from,
          to: process.env.ORDER_NOTIFICATION_EMAIL,
          subject: `New order received | ${orderNumber}`,
          text: ownerText,
          html: htmlEmail('New order received', 'A new order has been placed through the Rangoli Mats website.', false),
        });
        if (ownerResult.error) console.error('Resend rejected owner order notification:', ownerResult.error);
        else console.info('Owner order notification accepted by Resend:', { id: ownerResult.data?.id, to: process.env.ORDER_NOTIFICATION_EMAIL });
        else console.info('Owner order notification accepted by Resend:', ownerResult.data?.id);
      } catch (emailError) {
        console.error('Owner order notification failed:', emailError);
      }

      try {
        const customerResult = await resend.emails.send({
          from,
          to: c.email!,
          subject: `Your Rangoli Mats order confirmation | ${orderNumber}`,
          text: customerText,
          html: htmlEmail('Order confirmation', `Hello ${esc(c.name)}, thank you for placing your order. We have received it successfully.`, true),
        });
        if (customerResult.error) console.error('Resend rejected customer order confirmation:', customerResult.error);
        else console.info('Customer order confirmation accepted by Resend:', { id: customerResult.data?.id, to: c.email });
        else console.info('Customer order confirmation accepted by Resend:', customerResult.data?.id);
      } catch (emailError) {
        console.error('Customer order confirmation failed:', emailError);
      }
    } else {
      console.warn('Order saved, but email notifications are not configured. Check RESEND_API_KEY and ORDER_NOTIFICATION_EMAIL.');
    }

    return NextResponse.json({ ok: true, order_number: orderNumber });
  } catch (error) {
    console.error('Place order failed:', error);

    // Best-effort cleanup avoids leaving a partial order if an insert failed.
    try {
      const db = adminDb();
      if (orderId) await db.from('orders').delete().eq('order_id', orderId);
      if (customerId) await db.from('customers').delete().eq('customer_id', customerId);
    } catch (cleanupError) {
      console.error('Order cleanup failed:', cleanupError);
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to place your order. Please try again.' },
      { status: 500 }
    );
  }
}
