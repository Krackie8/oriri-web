/** The line under one of Ren's places on Home: the area only. Prices stay internal (DEC-026), even ones Ren typed. */
export const placeMeta = (place: { area?: string; price?: string }): string => (place.area || '').trim();
