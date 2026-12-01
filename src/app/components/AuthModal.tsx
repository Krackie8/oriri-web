import { useEffect } from 'react';
import { goToSignIn } from './signInPath';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionType?: 'like' | 'comment' | 'general';
}

/**
 * Asked to sign someone in, this sends them to Join (email link or Google). The old modal offered a
 * password sign-in that only pretended to sign in; Oriri has no passwords.
 */
export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    onClose();
    goToSignIn();
  }, [isOpen, onClose]);
  return null;
}
