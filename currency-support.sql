-- Billix: per-business currency support
-- Existing businesses keep their current amounts and default to TRY.
alter table public.businesses
  add column if not exists currency text not null default 'TRY';

alter table public.businesses
  drop constraint if exists businesses_currency_supported;

alter table public.businesses
  add constraint businesses_currency_supported
  check (currency in ('TRY','USD','EUR','GBP','CAD','AUD','CHF','JPY','CNY','INR','AED','SAR'));
