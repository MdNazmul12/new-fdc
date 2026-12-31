import { NextResponse } from 'next/server';
import { getMessagingSettings, setSmsEnabled } from '../../../../lib/messaging-settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const settings = await getMessagingSettings();
    return NextResponse.json(settings);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (typeof body.smsEnabled !== 'boolean') {
      return NextResponse.json(
        { error: 'smsEnabled boolean field is required' },
        { status: 400 }
      );
    }

    const updated = await setSmsEnabled(body.smsEnabled, body.updatedBy || 'Admin');
    return NextResponse.json({ success: true, ...updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
