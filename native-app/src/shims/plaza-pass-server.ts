/**
 * Shim for `@/lib/plaza-pass-server` — kid-device passes have no Lane 1
 * endpoint yet. The plaza already falls back to local solo play and
 * the parent pass card degrades to its empty state on rejection.
 */
import { deferred, type FnArgs } from "../lib/api";
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyArgs = FnArgs<any>;

export const createPlazaDevicePass = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const listPlazaDevicePasses = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const revokePlazaDevicePass = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassState = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassEarn = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassSpend = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassSaveGame = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassEvent = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassCrewState = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassCrewHelp = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassCrewClaim = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
export const plazaPassLiveSync = async (_args?: AnyArgs): Promise<any> => deferred("Kid-device passes");
