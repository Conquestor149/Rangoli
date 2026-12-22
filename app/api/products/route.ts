import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Public catalogue reads use the anon client and the existing
    // "Public can view active products" RLS policy.
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('availability', true)
      .order('display_order', { ascending: true });

    if (error) {
      console.error('Product catalogue query failed:', error);
      return NextResponse.json(
        { error: 'Unable to load products from the database.', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ products: data ?? [] });
  } catch (error) {
    console.error('Product catalogue API failed:', error);
    return NextResponse.json(
      {
        error: 'Unable to load products from the database.',
        details: error instanceof Error ? error.message : 'Unknown server error',
      },
      { status: 500 }
    );
  }
}
