import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const SidebarContext = createContext(null);
// Desktop and laptop share the icon rail; only phones use an overlay drawer.
const DESKTOP_QUERY = "(min-width: 768px)";

export function SidebarProvider({ children }) {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  const [isSidebarPinned, setIsSidebarPinned] = useState(false);
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const isSidebarExpanded = isSidebarPinned || isSidebarHovered;
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const handleChange = event => {
      setIsDesktop(event.matches);
      setIsSidebarPinned(false);
      setIsSidebarHovered(false);
      setIsMobileSidebarOpen(false);
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const closeSidebar = useCallback(() => {
    setIsSidebarPinned(false);
    setIsSidebarHovered(false);
    setIsMobileSidebarOpen(false);
  }, []);

  const toggleSidebar = useCallback(() => {
    if (isDesktop) {
      setIsSidebarPinned(current => !current);
      setIsSidebarHovered(false);
    }
    else setIsMobileSidebarOpen(current => !current);
  }, [isDesktop]);

  const expandSidebarOnHover = useCallback(() => {
    if (isDesktop) setIsSidebarHovered(true);
  }, [isDesktop]);
  const endSidebarHover = useCallback(() => setIsSidebarHovered(false), []);

  return <SidebarContext.Provider value={{
    isDesktop, isSidebarExpanded, isMobileSidebarOpen,
    isNavigationOpen: isDesktop ? isSidebarExpanded : isMobileSidebarOpen,
    closeSidebar, toggleSidebar, expandSidebarOnHover, endSidebarHover,
  }}>{children}</SidebarContext.Provider>;
}

export const useSidebar = () => useContext(SidebarContext);
