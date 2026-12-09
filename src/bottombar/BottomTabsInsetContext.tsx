import React, { createContext, useContext, useMemo } from 'react';

const BottomTabsInsetContext = createContext(0);

export function BottomTabsInsetProvider({ inset = 0, children }: { inset?: number; children: React.ReactNode }) {
  const value = useMemo(() => inset, [inset]);
  return <BottomTabsInsetContext.Provider value={value}>{children}</BottomTabsInsetContext.Provider>;
}

export function useBottomTabsInset() {
  return useContext(BottomTabsInsetContext);
}

export default BottomTabsInsetContext;
