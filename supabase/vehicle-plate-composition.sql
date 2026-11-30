-- The original valid_plate constraint checks the length and character set.
-- Existing vehicles can retain historical plates without a letter or a digit.
alter table public.vehicles
  add constraint vehicle_plate_letters_and_digits
  check (plate ~ '[A-Z]' and plate ~ '[0-9]') not valid;
