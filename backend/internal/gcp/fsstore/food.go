package fsstore

import (
	"context"

	"google.golang.org/api/iterator"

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

// users/{uid}/food_devices/{deviceId}: hồ sơ Gemini Nano theo thiết bị.

func (s *Store) FoodDevices(ctx context.Context, uid string) ([]food.Device, error) {
	it := s.user(uid).Collection("food_devices").Limit(20).Documents(ctx)
	defer it.Stop()
	out := []food.Device{}
	for {
		snap, err := it.Next()
		if err == iterator.Done {
			return out, nil
		}
		if err != nil {
			return nil, err
		}
		var d food.Device
		if err := snap.DataTo(&d); err != nil {
			return nil, err
		}
		if d.OnDeviceMs == nil {
			d.OnDeviceMs = []int{}
		}
		out = append(out, d)
	}
}

func (s *Store) PutFoodDevice(ctx context.Context, uid string, d food.Device) error {
	_, err := s.user(uid).Collection("food_devices").Doc(d.ID).Set(ctx, d)
	return err
}
