export type ErrorKind = '400' | '403' | '404' | '429' | '500' | '503' | 'offline' | 'avatar';
export declare const messages: Record<ErrorKind, [string,string]>;
export function illustration(kind:ErrorKind):string;
