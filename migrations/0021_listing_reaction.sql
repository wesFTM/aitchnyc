-- Like, dislike, or maybe on a listing. Existing rows stay likes.

ALTER TABLE listing_likes ADD COLUMN reaction TEXT NOT NULL DEFAULT 'like';
