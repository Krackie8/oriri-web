import { useAuth } from './useAuth';
import { toast } from 'sonner@2.0.3';

export const useAuthHandlers = () => {
  const { signOut } = useAuth();

  const handleLogout = async () => {
    try {
      console.log('[useAuthHandlers] Logging out...');
      await signOut();
      toast.success('Signed out successfully');
    } catch (error) {
      console.error('[useAuthHandlers] Logout failed:', error);
    }
  };

  return {
    handleLogout,
  };
};