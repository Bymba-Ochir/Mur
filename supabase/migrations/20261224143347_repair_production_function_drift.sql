-- Production kept older copies of these functions. The definitions below repeat
-- the current ones, so a database that already has them does not change.
begin;

-- Production only checked the phone and description of a sitting listing.
create or replace function public.validate_sitting_input()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.phone is not null and new.phone <> '' then
    if regexp_replace(new.phone, '\D', '', 'g') !~ '^(976)?[0-9]{8}$' then
      raise exception 'Утасны дугаар 8 оронтой тоо байх ёстой';
    end if;
  end if;
  if new.description is not null and char_length(new.description) > 2000 then
    raise exception 'Тайлбар хэт урт байна (хамгийн ихдээ 2000 тэмдэгт)';
  end if;
  if new.place is not null and char_length(new.place) > 500 then
    raise exception 'Байршил хэт урт байна (хамгийн ихдээ 500 тэмдэгт)';
  end if;
  if new.experience is not null and char_length(new.experience) > 500 then
    raise exception 'Туршлагын мэдээлэл хэт урт байна (хамгийн ихдээ 500 тэмдэгт)';
  end if;
  if new.availability is not null and char_length(new.availability) > 500 then
    raise exception 'Цагийн мэдээлэл хэт урт байна (хамгийн ихдээ 500 тэмдэгт)';
  end if;
  if new.price is not null and (new.price < 0 or new.price > 100000000) then
    raise exception 'Үнийн дүн буруу байна';
  end if;
  return new;
end;
$$;

-- Same five per hour limit. The production copies have unreadable error text.
create or replace function public.check_pet_rate_limit()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('pet-post:' || new.created_by::text,0));
  if new.phone <> '' then perform pg_advisory_xact_lock(hashtextextended('pet-phone:' || new.phone,0)); end if;
  if (select count(*) from (select 1 from public.pets where (created_by=new.created_by or (new.phone<>'' and phone=new.phone))
    and created_at > now()-interval '1 hour' limit 5) p) >= 5 then raise exception 'RATE_LIMIT: Хэт олон удаа мэдээлэл илгээлээ.'; end if;
  return new;
end;
$$;

create or replace function public.check_adoption_rate_limit()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('adoption-post:' || new.created_by::text,0));
  if new.phone <> '' then perform pg_advisory_xact_lock(hashtextextended('adoption-phone:' || new.phone,0)); end if;
  if (select count(*) from (select 1 from public.adoptions where (created_by=new.created_by or (new.phone<>'' and phone=new.phone))
    and created_at > now()-interval '1 hour' limit 5) a) >= 5 then raise exception 'RATE_LIMIT: Хэт олон удаа зар нийтлээ.'; end if;
  return new;
end;
$$;

-- The version without query_image_hash. The app always sends that argument.
drop function if exists public.match_pets_hybrid(
  extensions.vector, text, text, text, text, text,
  double precision, double precision, integer, double precision
);

commit;
