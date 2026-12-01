import { MobilettoConnection } from "mobiletto-base";
import { VolumeType, Volume_subDriver } from "yuebing-model";
export type MobilettoConnectionConfig = {
    key: string;
    secret?: string;
    opts?: Record<string, unknown>;
};
export type MobilettoConnectionConfigResolver<T extends Volume_subDriver> = {
    key: (cfg: T) => string;
    secret: (cfg: T) => string | undefined;
    opts: (cfg: T) => Record<string, unknown> | undefined;
};
export declare const resolveConnectionConfig: (volume: VolumeType) => MobilettoConnectionConfig;
export type VolumeConnectResult = {
    name: string;
    type: string;
    connection?: MobilettoConnection;
    error?: Error | unknown;
};
export declare const connectVolume: <T extends VolumeType>(volume: T) => Promise<VolumeConnectResult>;
