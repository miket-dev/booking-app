import { getEnv } from "./env";

export const getCalendarUrl = (slug: string) => `${getEnv().APP_URL}/c/${slug}`;
