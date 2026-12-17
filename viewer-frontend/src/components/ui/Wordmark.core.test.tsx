// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Wordmark } from './Wordmark';

describe('Wordmark', () => {
  it('renders the real LC Artesanal crest image on light surfaces without legacy SVG icons', () => {
    const { container } = render(<Wordmark tone="light" />);

    expect(screen.getByText('Luis Carballo - Carpinteria')).toBeInTheDocument();
    expect(container.querySelectorAll('svg')).toHaveLength(0);

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBeTruthy();
    expect(img?.getAttribute('aria-hidden')).toBe('true');
    expect(img?.className).not.toContain('invert');
  });

  it('inverts the charcoal crest for high contrast on dark viewer surfaces', () => {
    const { container } = render(<Wordmark tone="dark" />);

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.className).toContain('invert');
  });
});
