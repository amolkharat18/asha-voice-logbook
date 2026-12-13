import React, { createContext, useContext, useEffect, useState } from "react";
import { initDatabase } from "@/db/database";
import type { UserRole } from "@/domain/types";

export const ASHA_WORKER_PROFILE = {
  id: "asha-01",
  name: "Sunita Patil",
  ward: "Ward 4 - Kalwa",
  displayLabel: "Sunita Patil • Ward 4, Kalwa",
};

export const PHC_SUPERVISOR_PROFILE = {
  id: "sup-01",
  name: "Dr. R. Deshmukh",
  block: "Thane Rural Block",
  displayLabel: "Dr. R. Deshmukh • Medical Officer / ANM",
};

interface RoleContextValue {
  role: UserRole;
  setRole: (role: UserRole) => void;
  dbReady: boolean;
  dbError: string | null;
}

const RoleContext = createContext<RoleContextValue>({
  role: "asha_worker",
  setRole: () => {},
  dbReady: false,
  dbError: null,
});

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<UserRole>("asha_worker");
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void initDatabase()
      .then(() => {
        if (active) {
          setDbReady(true);
        }
      })
      .catch((err) => {
        if (active) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn("[RoleProvider] SQLite init failed:", msg);
          setDbError(msg);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <RoleContext.Provider value={{ role, setRole, dbReady, dbError }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}
