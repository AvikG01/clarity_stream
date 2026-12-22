import React, { useState } from 'react';
import PageTitle from '../../Utilities/PageTitle';
import SectionTitle from '../../Utilities/SectionTitle';
import Container from '../../Utilities/Container';
import { FcGoogle } from "react-icons/fc";
import useAuth from '../../Hooks/useAuth';
import useAxios from '../../Hooks/useAxios';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'react-toastify';

const Login = () => {
  const { signInUser, signInWithGoogle, isFirebaseConfigured } = useAuth();
  const axiosSecure = useAxios();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      await signInUser(data.email.trim(), data.password);
      toast.success('Login successful!');
      navigate(redirectTo, { replace: true });
    } catch (error) {
      toast.error(error?.message || 'Login failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsSubmitting(true);
    try {
      const userCredential = await signInWithGoogle();
      if (isFirebaseConfigured && userCredential?.user) {
        const googleUser = userCredential.user;
        await axiosSecure.post('/users', {
          uid: googleUser.uid,
          name: googleUser.displayName || 'Student',
          email: googleUser.email,
          photoURL: googleUser.photoURL || '',
          role: 'Student',
          createdAt: new Date(),
        });
      }
      toast.success('Google login successful!');
      navigate(redirectTo, { replace: true });
    } catch (error) {
      toast.error(error?.message || 'Google login failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="sectionPadding">
      <PageTitle title="Login" />

      <Container>
        {/* Title */}
        <div className="text-center">
          <SectionTitle customStyle="mb-3!" sectionName="Login Now" />

          <h3 className="mb-6 text-2xl font-semibold">
            Login to your <span className="text-accent-content">ClarityStream</span> account
          </h3>
        </div>

        {/* Form Card */}
        <div className="max-w-md mx-auto p-6 bg-white rounded-lg shadow-md">

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            {/* Email */}
            <input
              type="email"
              placeholder="Email"
              className="input input-bordered w-full"
              {...register('email', { required: 'Email is required' })}
            />
            {errors.email && <p className="text-error text-sm">{errors.email.message}</p>}

            {/* Password */}
            <input
              type="password"
              placeholder="Password"
              className="input input-bordered w-full"
              {...register('password', { required: 'Password is required' })}
            />
            {errors.password && <p className="text-error text-sm">{errors.password.message}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className='inline-flex justify-center items-center gap-2 mb-2 px-5 py-2.5 rounded-lg font-semibold shadow-soft bg-primary text-white transition-colors duration-300 ease-linear hover:bg-accent hover:text-primary disabled:opacity-60'>
              {isSubmitting ? 'Logging in...' : 'Login'}
            </button>
          </form>

          {/* OR Divider */}
          <div className="text-center">
            <p className="text-sm">OR</p>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleGoogleLogin}
              className='inline-flex items-center justify-center gap-2 mt-2 px-5 py-2.5 w-full rounded-lg font-semibold border border-primary text-primary bg-white transition-colors duration-300 ease-linear 
        hover:bg-accent-content hover:text-white hover:border-accent-content disabled:opacity-60'>
              <FcGoogle /> Login with Google
            </button>
          </div>

          {/* Link to Register */}
          <p className="mt-4 text-center text-sm">
            Don’t have an account?{' '}
            <Link to="/register" className="text-accent font-semibold hover:underline">
              Register
            </Link>
          </p>
        </div>
      </Container>
    </section>
  );
};

export default Login;
