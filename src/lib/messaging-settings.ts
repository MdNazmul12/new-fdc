import clientPromise from './mongodb';

export const MESSAGING_SETTINGS_ID = 'messaging_settings';

export interface MessagingSettings {
  id: string;
  smsEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export async function getMessagingSettings(): Promise<MessagingSettings> {
  try {
    const client = await clientPromise;
    const db = client.db();
    const doc = await db.collection('settings').findOne(
      { id: MESSAGING_SETTINGS_ID },
      { projection: { _id: 0 } }
    );

    if (doc && typeof doc.smsEnabled === 'boolean') {
      return {
        id: MESSAGING_SETTINGS_ID,
        smsEnabled: doc.smsEnabled,
        updatedAt: doc.updatedAt || '',
        updatedBy: doc.updatedBy || 'System',
      };
    }
  } catch (err) {
    console.warn('Error reading messaging settings:', err);
  }

  return {
    id: MESSAGING_SETTINGS_ID,
    smsEnabled: true,
    updatedAt: '',
    updatedBy: 'Default',
  };
}

export async function getSmsEnabled(): Promise<boolean> {
  const settings = await getMessagingSettings();
  return settings.smsEnabled;
}

export async function setSmsEnabled(
  smsEnabled: boolean,
  updatedBy: string = 'Admin'
): Promise<MessagingSettings> {
  const client = await clientPromise;
  const db = client.db();
  const payload: MessagingSettings = {
    id: MESSAGING_SETTINGS_ID,
    smsEnabled: Boolean(smsEnabled),
    updatedAt: new Date().toISOString(),
    updatedBy,
  };

  await db.collection('settings').updateOne(
    { id: MESSAGING_SETTINGS_ID },
    { $set: payload },
    { upsert: true }
  );

  return payload;
}
