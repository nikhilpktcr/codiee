export const DEMO_NUMS = [2, 4, 6, 8]

/** Typed on the sign-in screen. A browser test runs it, so that it stays correct. */
export const DEMO_CODE = `nums = [${DEMO_NUMS.join(', ')}]
total = 0
for n in nums:
    total += n
print(total)`

export const DEMO_ANSWER = DEMO_NUMS.reduce((a, b) => a + b, 0)
