package fsstore

import (
	"context"

	"github.com/smartlife-lab/mimi/backend/internal/food"
)

// Mimi Food: users/{uid}/food_feedback/{scanId} và users/{uid}/food/profile. Chỉ máy chủ đọc/ghi.

func (s *Store) PutFoodFeedback(ctx context.Context, uid string, f food.Feedback) error {
	_, err := s.user(uid).Collection("food_feedback").Doc(f.ScanID).Set(ctx, f)
	return err
}

func (s *Store) FoodProfile(ctx context.Context, uid string) (food.Profile, error) {
	snap, err := s.user(uid).Collection("food").Doc("profile").Get(ctx)
	if isNotFound(err) {
		return food.Profile{Preferences: []string{}, Avoid: []string{}}, nil
	}
	if err != nil {
		return food.Profile{}, err
	}
	var p food.Profile
	if err := snap.DataTo(&p); err != nil {
		return food.Profile{}, err
	}
	if p.Preferences == nil {
		p.Preferences = []string{}
	}
	if p.Avoid == nil {
		p.Avoid = []string{}
	}
	return p, nil
}

func (s *Store) PutFoodProfile(ctx context.Context, uid string, p food.Profile) error {
	_, err := s.user(uid).Collection("food").Doc("profile").Set(ctx, p)
	return err
}
