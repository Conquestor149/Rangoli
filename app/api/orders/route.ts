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
      const detail = orderItems
        .map((item) => `${item.product_id} | ${item.product_name_snapshot} | Qty ${item.quantity} | ₹${item.item_total}`)
        .join('\\n');

      try {
        const ownerResult = await resend.emails.send({
          from,
          to: process.env.ORDER_NOTIFICATION_EMAIL,
          subject: `New Rangoli Mats order ${orderNumber}`,
          text: `New order received\\n${orderNumber}\\nCustomer: ${c.name}\\nMobile: ${c.mobile}\\nEmail: ${c.email || '-'}\\nAddress: ${c.address}, ${c.city || ''}, ${c.state || ''} - ${c.pincode || ''}\\n\\n${detail}\\n\\nSubtotal: ₹${subtotal}\\nDiscount: ₹${discount}\\nTotal: ₹${finalAmount}\\nPayment: ${body.payment_method || 'UPI / Bank Transfer'}`,
        });
        if (ownerResult.error) {
          console.error('Resend rejected owner order notification:', ownerResult.error);
        } else {
          console.info('Owner order notification accepted by Resend:', ownerResult.data?.id);
        }
      } catch (emailError) {
        console.error('Owner order notification failed:', emailError);
      }

      if (c.email) {
        try {
          const customerResult = await resend.emails.send({
            from,
            to: c.email,
            subject: `Order received: ${orderNumber}`,
            text: `Hello ${c.name},\\n\\nThank you for your order. Your order has been received successfully.\\n\\nORDER DETAILS\\nOrder number: ${orderNumber}\\n\\nCUSTOMER DETAILS\\nName: ${c.name}\\nPhone: ${c.mobile}\\nEmail: ${c.email}\\nDelivery address: ${c.address}\\nCity: ${c.city || '-'}\\nState: ${c.state || '-'}\\nPIN code: ${c.pincode || '-'}\\nPayment method: ${body.payment_method}\\n\\nITEMS ORDERED\\n${detail}\\n\\nSubtotal: ₹${subtotal.toFixed(2)}\\nDiscount: ₹${discount.toFixed(2)}\\nOrder total: ₹${finalAmount.toFixed(2)}\\n\\nWe will contact you to confirm the order and offline payment details.\\n\\nThank you,\\nRangoli Mats`,
          });
          if (customerResult.error) {
            console.error('Resend rejected customer order confirmation:', customerResult.error);
          } else {
            console.info('Customer order confirmation accepted by Resend:', customerResult.data?.id);
          }
        } catch (emailError) {
          console.error('Customer order confirmation failed:', emailError);
        }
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
