-- 0015 and 0016: listing details, publish checks, photo limits, AI-edited images, area places.
do $$
declare
  o uuid := tests.new_user('details-owner@test.local');
  p uuid := tests.new_user('details-pro@test.local');
  l uuid; s uuid; pl uuid; src uuid;
begin
  insert into public.subscriptions (user_id, plan, status, stripe_customer_id) values (p, 'pro', 'active', 'cus_test_details');
  perform tests.as_user(o);

  -- A rental can always be saved as a draft, and the owner sees it.
  insert into public.listings (property_type, owner_id, mode, intent, title, city, price_monthly, amenities)
  values ('apartment', o, 'rent', 'rent_out', 'Draft flat', 'Valencia', 1000, '[{"kind":"pool","access":null}]') returning id into l;
  perform tests.expect_count(format('select 1 from public.listings where id = %L and status = ''draft''', l), 1);

  -- Each missing answer blocks publishing, one after the other.
  perform tests.expect_error(format('update public.listings set status = ''published'' where id = %L', l), '23514');
  update public.listings set max_occupants = 4 where id = l;
  perform tests.expect_error(format('update public.listings set status = ''published'' where id = %L', l), '23514');
  update public.listings set rental_conditions_declared = true where id = l;
  perform tests.expect_error(format('update public.listings set status = ''published'' where id = %L', l), '23514');
  update public.listings set amenities = '[{"kind":"pool","access":"shared"}]', confirmations = '[{"key":"ai:x","status":"answered"}]' where id = l;
  perform tests.expect_error(format('update public.listings set status = ''published'' where id = %L', l), '23514');
  update public.listings set confirmations = '[{"key":"ai:x","status":"confirmed"}]', rent_to_own = '{"term_months":36,"credit":{"type":"full"}}' where id = l;
  perform tests.expect_error(format('update public.listings set status = ''published'' where id = %L', l), '23514');
  update public.listings set rent_to_own = '{"term_months":36,"purchase_price":250000,"credit":{"type":"partial","percent":25}}' where id = l;
  update public.listings set status = 'published' where id = l;
  -- Live listings can still be edited, even one that predates the checks.
  update public.listings set max_occupants = null, title = 'Edited live' where id = l;

  -- A sale needs no rental answers, but does need amenity access.
  perform tests.expect_error(format('insert into public.listings (property_type, owner_id, mode, intent, title, city, status, amenities) values (''apartment'', %L, ''buy'', ''sell'', ''Sale'', ''Jávea'', ''published'', ''[{"kind":"gym"}]'')', o), '23514');

  -- Values out of range.
  perform tests.expect_error(format('update public.listings set max_occupants = 0 where id = %L', l), '23514');
  perform tests.expect_error(format('update public.listings set advance_rent_months = 99 where id = %L', l), '23514');
  perform tests.expect_error(format('update public.listings set currency = ''euro'' where id = %L', l), '23514');
  perform tests.expect_error(format('update public.listings set amenities = ''{}'' where id = %L', l), '23514');

  -- Free plan: 20 photos, not 21. One cover.
  insert into public.listings (property_type, owner_id, mode, intent, title, city) values ('apartment', o, 'buy', 'sell', 'Photos', 'Sitges') returning id into s;
  insert into public.listing_images (listing_id, url, sort_order, category, category_source, is_cover)
    select s, 'https://www.zouza.ai/photos/' || n, n, 'bedroom', 'ai', n = 1 from generate_series(1, 20) n;
  perform tests.expect_error(format('insert into public.listing_images (listing_id, url) values (%L, ''https://www.zouza.ai/photos/21'')', s), '23514');
  -- Order and cover change together, only through the function, only for the owner.
  perform tests.expect_error(format('update public.listing_images set is_cover = true where listing_id = %L and sort_order = 2', s), '42501');
  perform public.arrange_listing_images(s, (select array_agg(id order by sort_order desc) from public.listing_images where listing_id = s),
    (select id from public.listing_images where listing_id = s and sort_order = 5), array['pool']);
  perform tests.expect_count(format('select 1 from public.listing_images where listing_id = %L and is_cover and sort_order = 15', s), 1);
  perform tests.expect_count(format('select 1 from public.listing_images where listing_id = %L and category = ''pool'' and sort_order = 0', s), 1);
  perform tests.expect_count(format('select 1 from public.listing_images where listing_id = %L and category = ''bedroom''', s), 19);
  perform tests.as_user(p);
  perform tests.expect_error(format('select public.arrange_listing_images(%L, array[]::uuid[])', s), '42501');
  perform tests.as_user(o);
  -- AI-edited images need a Pro plan.
  select id into src from public.listing_images where listing_id = s limit 1;
  perform tests.expect_error(format('insert into public.listing_images (listing_id, url, kind, source_image_id) values (%L, ''x'', ''virtually_staged'', %L)', s, src), '42501');

  perform tests.as_user(p);
  insert into public.listings (property_type, owner_id, mode, intent, title, city) values ('apartment', p, 'buy', 'sell', 'Pro home', 'Málaga') returning id into pl;
  insert into public.listing_images (listing_id, url, sort_order) select pl, 'https://www.zouza.ai/photos/p' || n, n from generate_series(1, 20) n;
  select id into src from public.listing_images where listing_id = pl limit 1;
  -- An edited version keeps its original and takes no photo slot; it must come from the same listing.
  insert into public.listing_images (listing_id, url, kind, source_image_id) values (pl, 'y', 'virtually_staged', src);
  perform tests.expect_error(format('insert into public.listing_images (listing_id, url, kind) values (%L, ''z'', ''ai_redesigned'')', pl), '23514');
  -- Passing an edited image off as a photo by changing its kind is refused by the photo limit.
  perform tests.expect_error(format('update public.listing_images set kind = ''photo'', source_image_id = null where listing_id = %L and url = ''y''', pl), '42501');

  -- Area places: anyone reads, no client writes.
  perform tests.expect_error('insert into public.area_places (area, category, places) values (''39.470,-0.376'', ''park'', ''[]'')', '42501');
  perform tests.as_anon();
  perform tests.expect_count('select 1 from public.area_places', 0);
end $$;
