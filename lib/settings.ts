import { cache } from "react";
import { query } from "./db";

export type Settings = {
  club_name: string; club_address: string; club_phone: string; club_email: string;
  open_min: number; close_min: number; duration: number; step: number;
  price_cents: number; days_ahead: number; max_active: number; cancel_hours: number;
};
export type Court = { id: number; name: string; active: boolean };

export const getSettings = cache(async () => (await query<Settings>("select * from settings"))[0]);
export const getCourts = cache(() => query<Court>("select id,name,active from courts order by id"));
