import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Route skips the session requirement, CSRF and the success envelope. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RAW_RESPONSE_KEY = 'rawResponse';
/** Route returns its body as-is instead of the `{ data }` envelope. */
export const RawResponse = () => SetMetadata(RAW_RESPONSE_KEY, true);
