import { randomUUID } from 'node:crypto';

/** Every table's primary key is an app-generated UUID v4 varchar(36). */
export function newId(): string {
  return randomUUID();
}
