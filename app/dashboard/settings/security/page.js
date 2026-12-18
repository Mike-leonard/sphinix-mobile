import React from 'react';
import { getResolvedSettings } from '@/actions/settings';
import SecurityForm from '@/app/dashboard/settings/security/_components/SecurityForm';

export default async function Page() {
  const settings = await getResolvedSettings();
  return <SecurityForm initialSettings={settings} />;
}
