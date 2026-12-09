WITH practice AS (
    INSERT INTO problems (
        title, slug, statement_md, input_format, output_format, constraints_text,
        difficulty, is_published
    )
    VALUES (
        'Add Two Integers', 'add-two-integers',
        'Read two integers and print their sum.',
        'The input contains two space-separated integers on one line.',
        'Print a single integer, the sum of the two inputs.',
        'Each input is between -1,000,000 and 1,000,000 inclusive.',
        'easy', TRUE
    )
    ON CONFLICT (slug) DO NOTHING
    RETURNING id
)
INSERT INTO test_cases (problem_id, input, expected_output, is_sample, order_index)
SELECT id, cases.input, cases.output, cases.sample, cases.position
FROM practice
CROSS JOIN (VALUES
    ('3 5', '8', TRUE, 0),
    ('-12 5', '-7', FALSE, 1),
    ('0 0', '0', FALSE, 2),
    ('1000000 1000000', '2000000', FALSE, 3)
) AS cases(input, output, sample, position);
