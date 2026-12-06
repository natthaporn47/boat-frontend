import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { createMissionController } from '../services/missionController';

const MissionContext = createContext(null);
export function MissionProvider({ children }) {
  const [controller] = useState(createMissionController);
  useEffect(() => () => controller.dispose(), [controller]);
  return <MissionContext.Provider value={controller}>{children}</MissionContext.Provider>;
}
export function useMission() {
  const controller = useContext(MissionContext);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  return { state, controller };
}
