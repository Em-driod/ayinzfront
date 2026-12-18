import api from './api';

interface PayOptions {
    planId: string;
    onSuccess: (user: { subscription: string }) => void;
    onError: (message: string) => void;
    onClose: () => void;
}

/**
 * Subscription checkout. The server issues the reference, amount and email;
 * after payment the server verifies that exact reference with Paystack.
 */
export async function startSubscriptionPayment({ planId, onSuccess, onError, onClose }: PayOptions) {
    const pstack = (window as any).PaystackPop;
    if (!pstack) {
        onError('Payment system failed to load. Please refresh the page or check your internet connection.');
        return onClose();
    }

    const publicKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY;
    if (!publicKey) {
        onError('Configuration error: Missing Paystack key. Please contact support.');
        return onClose();
    }

    let init: { reference: string; amount: number; email: string; currency: string };
    try {
        const res = await api.post('/user/initialize-payment', { subscription: planId });
        init = res.data;
    } catch (err: any) {
        onError(err.response?.data?.error || 'Could not start payment. Please try again.');
        return onClose();
    }

    try {
        const handler = pstack.setup({
            key: publicKey,
            email: init.email,
            amount: Math.round(init.amount * 100), // kobo
            currency: init.currency,
            ref: init.reference,
            callback: (response: any) => {
                const reference = response.reference || response.trxref || init.reference;
                (async () => {
                    try {
                        const res = await api.post('/user/upgrade-subscription', { paymentReference: reference });
                        onSuccess(res.data.user);
                    } catch (err: any) {
                        onError(
                            (err.response?.data?.error || 'Payment received but verification failed.') +
                            ' Reference: ' + reference
                        );
                    } finally {
                        onClose();
                    }
                })();
            },
            onClose
        });
        handler.openIframe();
    } catch (err: any) {
        onError('An error occurred during payment initialization.');
        onClose();
    }
}
