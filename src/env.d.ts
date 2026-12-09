declare const __PREVIEW__: boolean;
declare const __WORKER_SOURCE__: string;
declare function GM_getValue<T>(key: string, fallback: T): T;
declare function GM_setValue(key: string, value: unknown): void;
declare function GM_addValueChangeListener(key: string, callback: (key: string, oldValue: unknown, newValue: unknown, remote: boolean) => void): number;
declare module '*.css' { const value: string; export default value; }
