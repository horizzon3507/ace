import { type ReactNode, createContext, useContext } from "react";

export const HomeThemeContext = createContext(false);

export function useHomeDark(): boolean {
  return useContext(HomeThemeContext);
}

export const DashboardThemeToggle = createContext<ReactNode>(null);
