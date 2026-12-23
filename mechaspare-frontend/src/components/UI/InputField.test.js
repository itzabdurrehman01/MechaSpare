import { render, screen, fireEvent } from '@testing-library/react';
import InputField from './InputField';

test('password can be shown and hidden, with a name for screen readers', () => {
  render(<InputField label="Password" name="password" type="password" value="abc" onChange={() => {}} />);
  const input = screen.getByLabelText(/^Password/);
  expect(input).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(input).toHaveAttribute('type', 'text');
});
