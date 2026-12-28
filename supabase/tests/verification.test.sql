-- 0018 and 0019: private email preferences, separate checks, private documents, manual review.
do $$
declare
  o uuid := tests.new_user('ver-owner@test.local');
  x uuid := tests.new_user('ver-stranger@test.local');
  r uuid := tests.new_user('ver-reviewer@test.local');
  l uuid; own uuid; c uuid; rc uuid;
begin
  insert into public.staff (user_id, role) values (r, 'reviewer');
  perform tests.as_user(o);
  insert into public.email_preferences (user_id, locale, alerts) values (o, 'de', false);
  insert into public.listings (property_type, owner_id, mode, intent, title, city, address_area) values ('apartment', o, 'buy', 'sell', 'Checked home', 'Dénia', 'Les Marines') returning id into l;

  -- Badges and results can't be written directly.
  perform tests.expect_error(format('update public.listings set verified_authorization = true where id = %L', l), '42501');
  perform tests.expect_error(format('insert into public.verification_checks (listing_id, kind, status) values (%L, ''identity'', ''passed'')', l), '42501');
  perform tests.expect_error(format('insert into public.staff (user_id, role) values (%L, ''admin'')', o), '42501');
  -- Nothing to review without a document, and documents only in one's own folder.
  perform tests.expect_error(format('select public.submit_verification(%L, ''identity'')', l), '23514');
  perform tests.expect_error(format('insert into public.verification_documents (listing_id, kind, path, file_name) values (%L, ''id_document'', %L, ''id.pdf'')', l, x || '/' || l || '/a.pdf'), '42501');
  insert into public.verification_documents (listing_id, kind, path, file_name) values
    (l, 'id_document', o || '/' || l || '/a.pdf', 'id.pdf'), (l, 'land_registry', o || '/' || l || '/b.pdf', 'nota.pdf'), (l, 'authorization_form', o || '/' || l || '/c.pdf', 'form.pdf');
  insert into storage.objects (bucket_id, name) values ('verification-docs', o || '/' || l || '/a.pdf');
  c := public.submit_verification(l, 'identity');
  own := public.submit_verification(l, 'ownership');
  -- The engagement form has to be filled in, not only uploaded.
  perform tests.expect_error(format('select public.submit_verification(%L, ''authorization'')', l), '23514');
  -- Evidence is locked during review, and so is the file.
  perform tests.expect_error(format('delete from public.verification_documents where listing_id = %L and kind = ''id_document''', l), '42501');
  delete from storage.objects where bucket_id = 'verification-docs';
  perform tests.expect_count('select 1 from storage.objects where bucket_id = ''verification-docs''', 1);
  perform tests.expect_error(format('select public.decide_verification(%L, ''passed'')', c), '42501');

  -- A stranger and a visitor see none of it.
  perform tests.as_user(x);
  perform tests.expect_count('select 1 from public.verification_documents', 0);
  perform tests.expect_count('select 1 from public.verification_checks', 0);
  perform tests.expect_count('select 1 from storage.objects where bucket_id = ''verification-docs''', 0);
  perform tests.expect_count('select 1 from public.email_preferences', 0);
  perform tests.expect_error(format('select public.submit_verification(%L, ''identity'')', l), '42501');
  perform tests.as_anon();
  perform tests.expect_error('select 1 from public.verification_documents', '42501');
  perform tests.expect_error('select 1 from public.listing_authorizations', '42501');
  perform tests.expect_error('select 1 from public.staff', '42501');

  -- The reviewer reads the evidence and decides. Identity alone gives the identity badge only.
  perform tests.as_user(r);
  perform tests.expect_count('select 1 from public.verification_documents', 3);
  perform tests.expect_count('select 1 from storage.objects where bucket_id = ''verification-docs''', 1);
  perform tests.expect_count(format('select 1 from public.listings where id = %L and status = ''draft''', l), 1);
  perform tests.expect_error(format('select public.decide_verification(%L, ''failed'')', own), '23514');
  perform public.decide_verification(c, 'in_review');
  perform public.decide_verification(c, 'passed');
  perform tests.as_admin();
  perform tests.expect_count(format('select 1 from public.listings where id = %L and verified_owner and not verified_property and not verified_authorization', l), 1);
  perform tests.as_user(r);
  perform public.decide_verification(own, 'needs_info', 'The extract is older than three months.');
  perform tests.as_user(o);
  perform tests.expect_count('select 1 from public.verification_checks where status = ''needs_info'' and message is not null', 1);
  perform tests.expect_count('select 1 from public.verification_events', 0);
  -- The owner replaces the document and submits again.
  delete from public.verification_documents where listing_id = l and kind = 'land_registry';
  insert into public.verification_documents (listing_id, kind, path, file_name) values (l, 'land_registry', o || '/' || l || '/d.pdf', 'nota2.pdf');
  perform public.submit_verification(l, 'ownership');
  perform tests.as_user(r);
  perform public.decide_verification(own, 'passed');
  -- The nightly clean-up (service role) may delete the evidence of a decided check, and the badge stays.
  perform tests.as_admin();
  delete from public.verification_documents where listing_id = l and kind = 'land_registry';
  perform tests.expect_count(format('select 1 from public.verification_documents where listing_id = %L and kind = ''land_registry''', l), 0);
  perform tests.expect_count(format('select 1 from public.listings where id = %L and verified_property', l), 1);
  -- Another home needs another ownership check; the person is still the same person.
  perform tests.as_user(o);
  update public.listings set title = 'Only a new title' where id = l;
  perform tests.expect_count(format('select 1 from public.listings where id = %L and verified_property', l), 1);
  update public.listings set address_area = 'Las Rotas' where id = l;
  perform tests.expect_count(format('select 1 from public.listings where id = %L and verified_owner and not verified_property', l), 1);

  -- A reviewer can't pass their own listing.
  perform tests.as_user(r);
  insert into public.listings (property_type, owner_id, mode, intent, title, city) values ('apartment', r, 'buy', 'sell', 'Mine', 'Altea') returning id into l;
  insert into public.verification_documents (listing_id, kind, path, file_name) values (l, 'id_document', r || '/' || l || '/a.pdf', 'id.pdf');
  rc := public.submit_verification(l, 'identity');
  perform tests.expect_error(format('select public.decide_verification(%L, ''passed'')', rc), '42501');
  -- Deleting a listing takes its checks and documents with it.
  delete from public.listings where id = l;
  perform tests.expect_count(format('select 1 from public.verification_documents where listing_id = %L', l), 0);
end $$;
