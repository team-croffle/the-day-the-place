import { placeListImage } from '@nest-vue/shared';

describe('placeListImage', () => {
  it('목록은 작은 사진을 쓰고, 없으면 원본으로 돌아간다', () => {
    expect(
      placeListImage({
        thumbnail: 'https://example.com/small.jpg',
        image: 'https://example.com/big.jpg',
      }),
    ).toBe('https://example.com/small.jpg');
    expect(placeListImage({ image: 'https://example.com/big.jpg' })).toBe(
      'https://example.com/big.jpg',
    );
    expect(placeListImage({ thumbnail: '', image: 'https://example.com/big.jpg' })).toBe(
      'https://example.com/big.jpg',
    );
    expect(placeListImage({})).toBeUndefined();
  });
});
