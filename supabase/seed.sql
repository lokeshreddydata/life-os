-- LIFEOS seed data.
--
-- Intentionally empty of user data: LIFEOS never ships sample measurements,
-- habits or scores. New accounts start with onboarding and empty states, and
-- every number shown in the app comes from records the user created.
--
-- Reference data (habit categories, metric types, etc.) is enforced by CHECK
-- constraints in the migrations, so nothing needs seeding here.
select 1;
