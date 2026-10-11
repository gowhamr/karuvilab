import { d } from '@/src/lib/calculator-utils';
export function calculateCoreInterest(input) {
    try {
        const P = d(input.principal);
        const R = d(input.rate);
        const T = d(input.time);
        let interest = d(0);
        switch (input.mode) {
            case 'daily':
                interest = P.mul(R).mul(T).div(365).div(100);
                break;
            case 'monthly':
                interest = P.mul(R).mul(T).div(12).div(100);
                break;
            case 'simple':
            case 'yearly':
            default:
                interest = P.mul(R).mul(T).div(100);
                break;
        }
        const finalAmount = P.add(interest);
        return {
            success: true,
            data: {
                principal: input.principal,
                totalInterest: interest.toNumber(),
                finalAmount: finalAmount.toNumber()
            }
        };
    }
    catch (err) {
        return {
            success: false,
            error: { code: 'CALC_ERROR', message: err.message || 'Error calculating core interest' }
        };
    }
}
export function calculateLoanInterest(input) {
    try {
        const P = d(input.principal);
        const R = d(input.rate);
        const T_years = d(input.time);
        const totalMonths = T_years.mul(12).toNumber();
        if (input.mode === 'flat') {
            const interest = P.mul(R).mul(T_years).div(100);
            const finalAmount = P.add(interest);
            const emi = finalAmount.div(totalMonths);
            return {
                success: true,
                data: {
                    principal: input.principal,
                    totalInterest: interest.toNumber(),
                    finalAmount: finalAmount.toNumber(),
                    emi: emi.toNumber()
                }
            };
        }
        // Reducing balance
        const monthlyRate = R.div(12).div(100);
        let emi = d(0);
        if (monthlyRate.gt(0)) {
            const onePlusRToN = d(1).add(monthlyRate).pow(totalMonths);
            emi = P.mul(monthlyRate).mul(onePlusRToN).div(onePlusRToN.sub(1));
        }
        else {
            emi = P.div(totalMonths);
        }
        if (input.mode === 'reducing') {
            const finalAmount = emi.mul(totalMonths);
            const interest = finalAmount.sub(P);
            return {
                success: true,
                data: {
                    principal: input.principal,
                    totalInterest: interest.toNumber(),
                    finalAmount: finalAmount.toNumber(),
                    emi: emi.toNumber()
                }
            };
        }
        if (input.mode === 'amortization' || input.mode === 'prepayment') {
            let balance = P;
            const schedule = [];
            let totalInterest = d(0);
            const prepayment = d(input.prepaymentAmount || 0);
            const prepayFreq = input.prepaymentFrequency || 12;
            for (let i = 1; i <= totalMonths && balance.gt(0); i++) {
                const interestForMonth = balance.mul(monthlyRate);
                let principalForMonth = emi.sub(interestForMonth);
                let paymentForMonth = emi;
                if (input.mode === 'prepayment' && i % prepayFreq === 0) {
                    principalForMonth = principalForMonth.add(prepayment);
                    paymentForMonth = paymentForMonth.add(prepayment);
                }
                if (balance.sub(principalForMonth).lt(0)) {
                    principalForMonth = balance;
                    paymentForMonth = principalForMonth.add(interestForMonth);
                }
                balance = balance.sub(principalForMonth);
                totalInterest = totalInterest.add(interestForMonth);
                schedule.push({
                    period: i,
                    payment: paymentForMonth.toNumber(),
                    principal: principalForMonth.toNumber(),
                    interest: interestForMonth.toNumber(),
                    balance: balance.toNumber()
                });
            }
            return {
                success: true,
                data: {
                    principal: input.principal,
                    totalInterest: totalInterest.toNumber(),
                    finalAmount: P.add(totalInterest).toNumber(),
                    emi: emi.toNumber(),
                    schedule,
                    timeSaved: totalMonths - schedule.length
                }
            };
        }
        throw new Error('Unsupported loan mode');
    }
    catch (err) {
        return {
            success: false,
            error: { code: 'CALC_ERROR', message: err.message || 'Error calculating loan interest' }
        };
    }
}
export function calculateRateUtility(input) {
    try {
        if (input.mode === 'rule_of_72') {
            if (!input.rate || input.rate <= 0)
                throw new Error('Rate must be positive');
            const time = d(72).div(input.rate);
            return { success: true, data: { time: time.toNumber(), rate: input.rate } };
        }
        const I = d(input.interest || 0);
        const P = d(input.principal || 0);
        const R = d(input.rate || 0);
        const T = d(input.time || 0);
        if (input.mode === 'find_rate') {
            if (P.lte(0) || T.lte(0))
                throw new Error('Principal and Time must be greater than 0');
            const rate = I.mul(100).div(P.mul(T));
            return { success: true, data: { rate: rate.toNumber(), principal: P.toNumber(), time: T.toNumber(), totalInterest: I.toNumber() } };
        }
        if (input.mode === 'find_principal') {
            if (R.lte(0) || T.lte(0))
                throw new Error('Rate and Time must be greater than 0');
            const principal = I.mul(100).div(R.mul(T));
            return { success: true, data: { principal: principal.toNumber(), rate: R.toNumber(), time: T.toNumber(), totalInterest: I.toNumber() } };
        }
        if (input.mode === 'find_time') {
            if (P.lte(0) || R.lte(0))
                throw new Error('Principal and Rate must be greater than 0');
            const time = I.mul(100).div(P.mul(R));
            return { success: true, data: { time: time.toNumber(), rate: R.toNumber(), principal: P.toNumber(), totalInterest: I.toNumber() } };
        }
        throw new Error('Unsupported rate utility mode');
    }
    catch (err) {
        return {
            success: false,
            error: { code: 'CALC_ERROR', message: err.message || 'Error calculating rate utility' }
        };
    }
}
export function calculateAdvanced(input) {
    try {
        const P = d(input.principal);
        const R = d(input.rate).div(100);
        const T = d(input.time);
        const N = d(input.frequency);
        if (input.mode === 'fv') {
            const fv = P.mul(d(1).add(R.div(N)).pow(N.mul(T)));
            return { success: true, data: { finalAmount: fv.toNumber(), principal: P.toNumber(), totalInterest: fv.sub(P).toNumber() } };
        }
        if (input.mode === 'ear' || input.mode === 'apy') {
            const ear = d(1).add(R.div(N)).pow(N).sub(1).mul(100);
            return { success: true, data: { effectiveRate: ear.toNumber(), rate: input.rate } };
        }
        if (input.mode === 'apr') {
            const fees = d(input.fees || 0);
            const interest = P.mul(R).mul(T); // Simple assumption for APR base
            const apr = fees.add(interest).div(P).div(T.mul(365)).mul(365).mul(100);
            return { success: true, data: { effectiveRate: apr.toNumber(), rate: input.rate } };
        }
        throw new Error('Unsupported advanced mode');
    }
    catch (err) {
        return {
            success: false,
            error: { code: 'CALC_ERROR', message: err.message || 'Error calculating advanced mode' }
        };
    }
}
