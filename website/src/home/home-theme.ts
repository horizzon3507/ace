import { createContext, useContext } from "react";

export const HomeThemeContext = createContext(false);

export function useHomeDark(): boolean {
  return useContext(HomeThemeContext);
}
