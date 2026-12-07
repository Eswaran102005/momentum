import { Redirect } from 'expo-router';
import React from 'react';

export default function LegacySignUpRedirect() {
  return <Redirect href="/register" />;
}
