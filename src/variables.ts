import type { JsonValue, Store, VariableAccess } from 'yuzuha';

export function readVariable(store: Store, key: string): Promise<JsonValue | undefined> {
  if (store.readVariable) return store.readVariable(key, Date.now);
  return store.read((state) => {
    if ((state.variableExpirations?.[key] ?? Infinity) <= Date.now()) return undefined;
    return state.variables[key];
  });
}

export function valueOf(vars: VariableAccess, key: string) {
  const item = vars.get(key);
  return (item?.expiresAt ?? Infinity) > Date.now() ? item?.value : undefined;
}

export function updateVariables<T>(store: Store, write: (vars: VariableAccess) => T): Promise<T> {
  if (store.updateVariables) return store.updateVariables(write);
  return store.update((state) => write({
    get(key) {
      if (!Object.hasOwn(state.variables, key)) return undefined;
      return {
        value: state.variables[key]!,
        expiresAt: state.variableExpirations?.[key] ?? null,
      };
    },
    set(key, value, expiry) {
      state.variables[key] = value;
      if (expiry !== null) {
        (state.variableExpirations ??= {})[key] = expiry;
      } else if (state.variableExpirations) {
        delete state.variableExpirations[key];
      }
    },
    delete(key) {
      delete state.variables[key];
      if (state.variableExpirations) delete state.variableExpirations[key];
    },
  }));
}
