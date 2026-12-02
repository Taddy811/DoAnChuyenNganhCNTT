"use client";
import { useSyncExternalStore } from 'react';
const subscribe = (callback: () => void) => { const query = matchMedia('(max-width: 767px)'); query.addEventListener('change', callback); return () => query.removeEventListener('change', callback); };
export const useMobileLayout = () => useSyncExternalStore(subscribe, () => matchMedia('(max-width: 767px)').matches, () => false);

