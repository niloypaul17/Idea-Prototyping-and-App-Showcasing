-- Three featured demo listings per kind, so the featured cover-flow row has something to flow.
update public.listings set featured = true
where is_demo and title in (
  'Social media assistant', 'Customer support (Bangla + English)',
  'Flutter developer intern', 'Research assistant intern',
  '2-bed flat for a small family', 'Studio room with attached bath'
);
